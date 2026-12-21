// a game you can step through: board, controls, every move explained, the full move list
import { Chess } from '/assets/vendor/chess.js';
import { Board, START, el, nice, fmtClock, fmtSpan, slideFor } from '/assets/board.js';
import { Engine, chances, evalText } from '/assets/engine.js';

const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const SIDE = { w: 'White', b: 'Black' };

// finished games come back from Lichess with engine notes and side lines; keep only the moves and clocks
export function cleanPgn(pgn) {
  const split = pgn.search(/\n\s*\n/);
  const headers = split < 0 ? '' : pgn.slice(0, split);
  const moves = split < 0 ? pgn : pgn.slice(split);
  let out = '', depth = 0, notes = [];
  // a move can carry several comments in a row; they're merged into one so the parser accepts them
  const flush = () => { if (notes.length) out += ` {${notes.join(' ')}} `; notes = []; };
  for (let i = 0; i < moves.length; i++) {
    const ch = moves[i];
    if (ch === '{') {
      const end = moves.indexOf('}', i);
      const body = moves.slice(i, end < 0 ? moves.length : end);
      if (depth === 0) {
        for (const re of [/%clk [\d:]+/, /%eval [#\d.-]+/]) {
          const m = re.exec(body);
          if (m) notes.push(`[${m[0]}]`);
        }
      }
      i = end < 0 ? moves.length : end;
    } else if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (depth > 0) continue;
    else if (ch === '$') { while (/\d/.test(moves[i + 1] || '')) i++; }
    else if (/\s/.test(ch)) out += ch;
    else { flush(); out += ch; }
  }
  flush();
  return headers + '\n\n' + out.replace(/[ \t]+/g, ' ').trim() + '\n';
}

export function readGame(pgn) {
  const chess = new Chess();
  chess.loadPgn(cleanPgn(pgn));
  const headers = chess.getHeaders();
  const comments = new Map(chess.getComments().map(c => [c.fen, c.comment]));
  const replay = new Chess();
  const steps = chess.history({ verbose: true }).map(m => {
    replay.move(m.san);
    const fen = replay.fen();
    const note = comments.get(fen) || '';
    const clk = /%clk (\d+):(\d+):(\d+)/.exec(note);
    // Lichess adds its own deep analysis to finished games, in pawns from White's side
    const ev = /%eval (#?)(-?[\d.]+)/.exec(note);
    const deep = ev ? (ev[1] ? { mate: +ev[2], cp: null, fen } : { cp: Math.round(+ev[2] * 100), mate: null, fen }) : null;
    return { move: m, fen, clock: clk ? +clk[1] * 3600 + +clk[2] * 60 + +clk[3] : null, deep };
  });
  return { headers, steps };
}

function material(fen) {
  let w = 0, b = 0;
  for (const ch of fen.split(' ')[0]) {
    const v = VALUE[ch.toLowerCase()];
    if (v === undefined) continue;
    if (ch === ch.toUpperCase()) w += v; else b += v;
  }
  const d = w - b;
  if (!d) return 'Material is level';
  const n = Math.abs(d);
  const what = n === 1 ? 'a pawn' : n === 3 ? 'a minor piece' : n === 5 ? 'an exchange-sized amount' : `${n} points`;
  return `${d > 0 ? 'White' : 'Black'} is up ${what}`;
}

// a move in plain words, like a commentator would say it
export function describe(m) {
  const who = SIDE[m.color];
  let s;
  if (m.flags.includes('k')) s = `${who} castles kingside, tucking the king away on ${m.to}.`;
  else if (m.flags.includes('q')) s = `${who} castles queenside, with the king going to ${m.to}.`;
  else if (m.flags.includes('e')) s = `${who}'s pawn takes en passant, landing on ${m.to}.`;
  else if (m.captured) s = `${who}'s ${NAMES[m.piece]} on ${m.from} takes the ${NAMES[m.captured]} on ${m.to}.`;
  else if (m.piece === 'p') s = m.flags.includes('b') ? `${who} pushes the ${m.from[0]}-pawn two squares to ${m.to}.` : `${who} pushes the pawn from ${m.from} to ${m.to}.`;
  else s = `${who} moves the ${NAMES[m.piece]} from ${m.from} to ${m.to}.`;
  if (m.promotion) s = s.replace(/\.$/, `, and it becomes a ${NAMES[m.promotion]}.`);
  if (m.san.includes('#')) s += ' Checkmate.';
  else if (m.san.includes('+')) s += ' Check.';
  return s;
}

const ICONS = {
  first: 'M6 5h2v14H6zM9.5 12 18 5v14z',
  prev: 'M15.5 5v14L7 12z',
  play: 'M8 5v14l11-7z',
  pause: 'M7 5h4v14H7zM13 5h4v14h-4z',
  next: 'M8.5 5v14L17 12z',
  last: 'M16 5h2v14h-2zM14.5 12 6 19V5z',
};

function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

function button(name, label) {
  const b = el('button', 'vw-btn');
  b.type = 'button';
  b.title = label;
  b.setAttribute('aria-label', label);
  b.append(icon(name));
  return b;
}

function playerBar(pos) {
  const row = el('div', `vw-player ${pos}`);
  row.append(el('span', 'sp-title'), el('span', 'sp-name'), el('span', 'sp-rating mono'), el('span', 'sp-clock mono'));
  return row;
}

function sanOf(fen, uci) {
  if (!uci || uci === '(none)') return null;
  try {
    const c = new Chess(fen);
    return c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' }).san;
  } catch (e) { return null; }
}

function verdict(r) {
  if (r.mate != null) return r.mate > 0 ? `White mates in ${r.mate}` : `Black mates in ${-r.mate}`;
  const v = r.cp / 100, a = Math.abs(v), side = v > 0 ? 'White' : 'Black';
  if (a < 0.3) return 'About level';
  if (a < 1) return `${side} is slightly better`;
  if (a < 2.5) return `${side} is clearly better`;
  return `${side} is winning`;
}

// how much a move gave away, measured in winning chances like Lichess does
function quality(before, after, move) {
  const sign = move.color === 'w' ? 1 : -1;
  const lost = sign * (chances(before) - chances(after));
  const uci = move.from + move.to + (move.promotion || '');
  if (before.best === uci) return { key: 'best', label: 'Best move' };
  const better = sanOf(before.fen, before.best);
  if (lost >= 0.15) return { key: 'blunder', label: 'Blunder', better };
  if (lost >= 0.1) return { key: 'mistake', label: 'Mistake', better };
  if (lost >= 0.05) return { key: 'inaccuracy', label: 'Inaccuracy', better };
  return { key: 'good', label: 'Good move' };
}

export class Viewer {
  constructor(host, { speed = 2200, keys = true, engine = false } = {}) {
    this.speed = speed;
    this.withEngine = engine;
    this.thinking = 0;
    this.game = { headers: {}, steps: [] };
    this.index = 0;
    this.live = false;
    this.follow = true;
    this.timer = null;

    const root = el('div', 'vw');
    const main = el('div', 'vw-main');
    this.top = playerBar('top');
    this.bottom = playerBar('bottom');
    const boardRow = el('div', 'vw-boardrow');
    const boardBox = el('div', 'vw-board');
    if (engine) {
      this.bar = el('div', 'vw-evalbar');
      this.barFill = el('span', 'fill');
      this.barNum = el('b', 'num mono');
      this.bar.append(this.barFill, this.barNum);
      this.bar.title = "The engine's view: the more white, the better White stands";
      boardRow.append(this.bar);
    }
    boardRow.append(boardBox);
    const controls = el('div', 'vw-controls');
    this.btn = {
      first: button('first', 'Start of the game'),
      prev: button('prev', 'Previous move (left arrow)'),
      play: button('play', 'Play through the moves'),
      next: button('next', 'Next move (right arrow)'),
      last: button('last', 'Latest move'),
    };
    this.liveBtn = el('button', 'vw-live', 'Back to live');
    this.liveBtn.type = 'button';
    this.liveBtn.hidden = true;
    controls.append(this.btn.first, this.btn.prev, this.btn.play, this.btn.next, this.btn.last, this.liveBtn);
    if (engine) {
      this.engineBtn = el('button', 'vw-engine-btn');
      this.engineBtn.type = 'button';
      controls.append(this.engineBtn);
    }
    main.append(this.top, boardRow, this.bottom, controls);
    // a live game's clock runs down between moves, like on a real board
    this.moveAt = Date.now();
    setInterval(() => { if (this.game) this.tickClock(); }, 1000);

    const side = el('div', 'vw-side');
    const explain = el('div', 'vw-explain');
    this.moveName = el('p', 'vw-move mono');
    this.says = el('p', 'vw-says');
    this.meta = el('p', 'vw-meta');
    this.engineLine = el('p', 'vw-engine');
    explain.append(this.moveName, this.says, this.engineLine, this.meta);
    this.list = el('ol', 'vw-list mono');
    this.list.setAttribute('aria-label', 'All moves');
    side.append(explain, this.list);

    root.append(main, side);
    host.append(root);
    this.root = root;
    this.board = new Board(boardBox, { coords: true });
    this.board.set(START);

    if (engine) {
      let on = true;
      try { on = localStorage.getItem('ep-engine') !== 'off'; } catch (e) { /* storage blocked, keep it on */ }
      this.setEngine(on);
      this.engineBtn.addEventListener('click', () => {
        this.setEngine(!this.engineOn);
        try { localStorage.setItem('ep-engine', this.engineOn ? 'on' : 'off'); } catch (e) { /* fine */ }
        this.think();
      });
    }

    this.btn.first.addEventListener('click', () => { this.stop(); this.go(0); });
    this.btn.prev.addEventListener('click', () => { this.stop(); this.go(this.index - 1); });
    this.btn.next.addEventListener('click', () => { this.stop(); this.go(this.index + 1); });
    this.btn.last.addEventListener('click', () => { this.stop(); this.go(this.game.steps.length); });
    this.btn.play.addEventListener('click', () => (this.timer ? this.stop() : this.play()));
    this.liveBtn.addEventListener('click', () => { this.stop(); this.go(this.game.steps.length); });
    this.list.addEventListener('click', e => {
      const li = e.target.closest('[data-i]');
      if (li) { this.stop(); this.go(Number(li.dataset.i)); }
    });
    if (keys) {
      document.addEventListener('keydown', e => {
        if (e.target.closest('input, textarea, select') || e.altKey || e.ctrlKey || e.metaKey) return;
        const map = { ArrowLeft: this.index - 1, ArrowRight: this.index + 1, Home: 0, End: this.game.steps.length };
        if (e.key in map) { e.preventDefault(); this.stop(); this.go(map[e.key]); }
        else if (e.key === ' ' && document.activeElement === document.body) { e.preventDefault(); this.timer ? this.stop() : this.play(); }
      });
    }
  }

  load(game, { at = 'end', live = false } = {}) {
    this.stop();
    this.game = game;
    this.live = live;
    this.moveAt = Date.now();
    const h = game.headers;
    const fill = (row, name, title, elo) => {
      row.querySelector('.sp-title').textContent = title || '';
      row.querySelector('.sp-name').textContent = nice(name);
      row.querySelector('.sp-rating').textContent = elo || '';
    };
    fill(this.bottom, h.White, h.WhiteTitle, h.WhiteElo);
    fill(this.top, h.Black, h.BlackTitle, h.BlackElo);
    this.drawList();
    this.index = -1;
    // spoiler-free: a finished game starts from move one instead of showing the end
    if (!live && at === 'end' && document.documentElement.dataset.spoilers === 'hide') at = 'start';
    this.go(at === 'start' ? 0 : game.steps.length, false);
  }

  // new moves came in while following a live game
  update(game) {
    const had = this.game.steps.length;
    const atEnd = this.index === had;
    this.game = game;
    this.drawList();
    const fresh = game.steps.length - had;
    if (fresh > 0) this.moveAt = Date.now();
    if (fresh <= 0) { this.paint(); return; }
    if (atEnd && !this.timer) {
      // step through what's new at a calm pace
      let i = had;
      const step = () => {
        if (this.index !== i) return;   // someone stepped away, stop following
        this.go(i + 1);
        i += 1;
        if (i < game.steps.length) setTimeout(step, 1200);
      };
      step();
    } else {
      this.paint();
    }
  }

  // how long the player to move has been thinking, from Lichess, so the clock starts right
  setThink(seconds) {
    if (seconds == null || !this.live) return;
    this.moveAt = Date.now() - seconds * 1000;
    this.tickClock();
  }

  tickClock() {
    const steps = this.game.steps;
    const over = this.game.headers.Result && this.game.headers.Result !== '*';
    if (!this.live || over || this.index !== steps.length) return;
    const side = steps.length % 2;   // 0: white to move
    let last = null;
    for (let j = side; j < steps.length; j += 2) if (steps[j].clock != null) last = steps[j].clock;
    if (last == null) return;
    const left = Math.max(0, last - (Date.now() - this.moveAt) / 1000);
    (side ? this.top : this.bottom).querySelector('.sp-clock').textContent = fmtClock(left);
  }

  // something to show in the move list before the first move
  setWaiting(nodes) {
    this.waiting = nodes;
    if (this.game && !this.game.steps.length) this.drawList();
  }

  drawList() {
    const steps = this.game.steps;
    this.list.classList.toggle('vw-wait', !steps.length && !!this.waiting);
    if (!steps.length && this.waiting) { this.list.replaceChildren(...this.waiting); return; }
    const rows = [];
    for (let j = 0; j < steps.length; j += 2) {
      const li = el('li', 'vw-row');
      li.append(el('span', 'vw-no', `${j / 2 + 1}.`));
      for (const k of [j, j + 1]) {
        if (k >= steps.length) break;
        const m = el('button', 'vw-mv', steps[k].move.san);
        m.type = 'button';
        m.dataset.i = k + 1;
        li.append(m);
      }
      rows.push(li);
    }
    const r = this.game.headers.Result;
    if (r && r !== '*') rows.push(el('li', 'vw-result', r.replace(/1\/2/g, '½')));
    this.list.replaceChildren(...rows);
  }

  go(i, animate = true) {
    const steps = this.game.steps;
    i = Math.max(0, Math.min(steps.length, i));
    if (i === this.index) return;
    const prev = this.index;
    this.index = i;
    const fen = i ? steps[i - 1].fen : START;
    if (animate && i === prev + 1) {
      this.board.set(fen, slideFor(steps[i - 1].move));
    } else if (animate && i === prev - 1) {
      this.board.set(fen, slideFor(steps[prev - 1].move, true));
    } else {
      this.board.set(fen);
    }
    const last = i ? steps[i - 1].move : null;
    this.board.mark(last && last.from, last && last.to);
    this.paint();
  }

  paint() {
    const steps = this.game.steps;
    const i = this.index;
    const n = steps.length;
    if (this.onPaint) this.onPaint(i, this.game);
    // clocks: the last clock each side had
    let wc = null, bc = null;
    for (let j = 0; j < i; j++) { if (j % 2 === 0) wc = steps[j].clock; else bc = steps[j].clock; }
    this.bottom.querySelector('.sp-clock').textContent = fmtClock(wc);
    this.top.querySelector('.sp-clock').textContent = fmtClock(bc);
    this.tickClock();
    const over = this.game.headers.Result && this.game.headers.Result !== '*';
    const white = i % 2 === 0;
    this.bottom.classList.toggle('turn', !over && i === n && white);
    this.top.classList.toggle('turn', !over && i === n && !white);

    if (!i) {
      this.moveName.textContent = 'Start';
      this.says.textContent = n ? '' : 'Not started yet';
      this.meta.textContent = '';
    } else {
      const s = steps[i - 1];
      const m = s.move;
      this.moveName.textContent = `${Math.ceil(i / 2)}.${m.color === 'b' ? '..' : ''} ${m.san}`;
      this.says.textContent = describe(m);
      const bits = [];
      const before = i > 2 ? steps[i - 3].clock : null;
      if (s.clock != null && before != null && before >= s.clock) bits.push(`Took ${fmtSpan(before - s.clock)}`);
      if (s.clock != null) bits.push(`${fmtClock(s.clock)} left`);
      bits.push(material(s.fen));
      this.meta.textContent = bits.join(' · ');
    }

    this.list.querySelectorAll('.now').forEach(b => b.classList.remove('now'));
    // moves not reached yet stay hidden in spoiler-free mode
    this.list.querySelectorAll('[data-i]').forEach(b => b.classList.toggle('ahead', Number(b.dataset.i) > i));
    const cur = this.list.querySelector(`[data-i="${i}"]`);
    if (cur) {
      cur.classList.add('now');
      // keep the current move in view inside the list, without scrolling the page
      const box = this.list;
      const top = cur.offsetTop;
      if (top < box.scrollTop || top > box.scrollTop + box.clientHeight - 40) box.scrollTo({ top: Math.max(0, top - box.clientHeight / 2), behavior: 'smooth' });
    }

    this.paintControls();
    this.think();
  }

  setEngine(on) {
    this.engineOn = on;
    if (on && !this.engine) this.engine = new Engine({ depth: 16 });
    this.engineBtn.textContent = on ? 'Engine on' : 'Engine off';
    this.engineBtn.classList.toggle('on', on);
    this.engineBtn.setAttribute('aria-pressed', on);
    this.root.classList.toggle('no-engine', !on);
    if (!on) { this.board.arrow(); this.engineLine.textContent = ''; }
  }

  // asks the engine about the position on the board, and how good the last move was
  think() {
    if (!this.withEngine || !this.engineOn || !this.engine) return;
    const token = ++this.thinking;
    const steps = this.game.steps;
    const i = this.index;
    const fen = i ? steps[i - 1].fen : START;
    const last = i ? steps[i - 1].move : null;
    this.engineLine.replaceChildren();
    if (last && last.san.includes('#')) {
      this.showBar({ mate: 0 }, last.color);
      this.board.arrow();
      this.engineLine.textContent = 'Checkmate';
      return;
    }
    this.engineLine.textContent = 'Thinking…';
    const live = r => {
      if (token !== this.thinking || !r) return;
      this.showBar(r);
      this.board.arrow(r.best.slice(0, 2), r.best.slice(2, 4));
    };
    this.engine.analyse(fen, live).then(async r => {
      if (token !== this.thinking) return;
      if (!r) { this.engineLine.textContent = 'No legal moves'; this.board.arrow(); return; }
      live(r);
      const bestSan = sanOf(fen, r.best);
      const line = [el('span', 'mono', evalText(r)), ` ${verdict(r)}.`];
      if (bestSan) line.push(` Best here: `, el('b', 'mono', bestSan), '.');
      this.engineLine.replaceChildren(...line);
      if (!last) return;
      // the position before this move tells us what it cost; Lichess's deeper numbers win when the game has them
      const deepAfter = steps[i - 1].deep;
      const deepBefore = i > 1 ? steps[i - 2].deep : { cp: 20, mate: null };
      let q;
      if (deepAfter && deepBefore) {
        const before = await this.engine.analyse(i > 1 ? steps[i - 2].fen : START);
        if (token !== this.thinking) return;
        q = quality({ ...deepBefore, best: before && before.best, fen: i > 1 ? steps[i - 2].fen : START }, deepAfter, last);
      } else {
        const before = await this.engine.analyse(i > 1 ? steps[i - 2].fen : START);
        if (token !== this.thinking || !before) return;
        q = quality(before, r, last);
      }
      if (!q) return;
      const chip = el('span', `q q-${q.key}`, q.label);
      this.moveName.append(' ', chip);
      if (q.better) this.engineLine.append(' ', el('span', 'dim', `${q.better} was stronger.`));
    });
  }

  showBar(r, matedBy) {
    if (!this.bar) return;
    const white = matedBy ? (matedBy === 'w' ? 1 : 0) : chances(r);
    this.barFill.style.height = `${white * 100}%`;
    this.barNum.textContent = matedBy ? '#' : evalText(r);
    this.bar.classList.toggle('black-ahead', white < 0.5);
  }

  paintControls() {
    const i = this.index;
    const n = this.game.steps.length;
    this.btn.first.disabled = this.btn.prev.disabled = i === 0;
    this.btn.next.disabled = this.btn.last.disabled = i === n;
    this.btn.play.disabled = i === n && !this.timer;
    this.btn.play.replaceChildren(icon(this.timer ? 'pause' : 'play'));
    this.btn.play.setAttribute('aria-label', this.timer ? 'Pause' : 'Play through the moves');
    const behind = n - i;
    this.liveBtn.hidden = !(this.live && behind > 0);
    this.liveBtn.textContent = behind > 1 ? `Back to live (${behind} moves)` : 'Back to live';
  }

  play() {
    if (this.index >= this.game.steps.length) this.go(0, false);
    const tick = () => {
      if (this.index >= this.game.steps.length) { this.stop(); return; }
      this.go(this.index + 1);
      this.timer = setTimeout(tick, this.speed);
      this.paintControls();
    };
    this.timer = setTimeout(tick, 400);
    this.paintControls();
  }

  stop() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.btn) this.paintControls();
  }
}
