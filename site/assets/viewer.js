// a game you can step through: board, controls, every move explained, the full move list
import { Chess } from '/assets/vendor/chess.js';
import { Board, START, el, nice, fmtClock, fmtSpan, slideFor } from '/assets/board.js';

const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const SIDE = { w: 'White', b: 'Black' };

export function readGame(pgn) {
  const chess = new Chess();
  chess.loadPgn(pgn);
  const headers = chess.getHeaders();
  const comments = new Map(chess.getComments().map(c => [c.fen, c.comment]));
  const replay = new Chess();
  const steps = chess.history({ verbose: true }).map(m => {
    replay.move(m.san);
    const fen = replay.fen();
    const clk = /%clk (\d+):(\d+):(\d+)/.exec(comments.get(fen) || '');
    return { move: m, fen, clock: clk ? +clk[1] * 3600 + +clk[2] * 60 + +clk[3] : null };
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

export class Viewer {
  constructor(host, { speed = 2200, keys = true } = {}) {
    this.speed = speed;
    this.game = { headers: {}, steps: [] };
    this.index = 0;
    this.live = false;
    this.follow = true;
    this.timer = null;

    const root = el('div', 'vw');
    const main = el('div', 'vw-main');
    this.top = playerBar('top');
    this.bottom = playerBar('bottom');
    const boardBox = el('div', 'vw-board');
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
    main.append(this.top, boardBox, this.bottom, controls);

    const side = el('div', 'vw-side');
    const explain = el('div', 'vw-explain');
    this.moveName = el('p', 'vw-move mono');
    this.says = el('p', 'vw-says');
    this.meta = el('p', 'vw-meta');
    explain.append(this.moveName, this.says, this.meta);
    this.list = el('ol', 'vw-list mono');
    this.list.setAttribute('aria-label', 'All moves');
    side.append(explain, this.list);

    root.append(main, side);
    host.append(root);
    this.board = new Board(boardBox, { coords: true });
    this.board.set(START);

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
    this.go(at === 'start' ? 0 : game.steps.length, false);
  }

  // new moves came in while following a live game
  update(game) {
    const had = this.game.steps.length;
    const atEnd = this.index === had;
    this.game = game;
    this.drawList();
    const fresh = game.steps.length - had;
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

  drawList() {
    const steps = this.game.steps;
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
    if (r && r !== '*') rows.push(el('li', 'vw-result', r.replace('1/2', '½')));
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
    // clocks: the last clock each side had
    let wc = null, bc = null;
    for (let j = 0; j < i; j++) { if (j % 2 === 0) wc = steps[j].clock; else bc = steps[j].clock; }
    this.bottom.querySelector('.sp-clock').textContent = fmtClock(wc);
    this.top.querySelector('.sp-clock').textContent = fmtClock(bc);
    const over = this.game.headers.Result && this.game.headers.Result !== '*';
    const white = i % 2 === 0;
    this.bottom.classList.toggle('turn', !over && i === n && white);
    this.top.classList.toggle('turn', !over && i === n && !white);

    if (!i) {
      this.moveName.textContent = 'Start';
      this.says.textContent = n ? 'The starting position. Step through with the arrows below, or your keyboard\'s ← and → keys.' : 'The game hasn\'t started yet. The first move shows up here as soon as it\'s played.';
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
    const cur = this.list.querySelector(`[data-i="${i}"]`);
    if (cur) {
      cur.classList.add('now');
      // keep the current move in view inside the list, without scrolling the page
      const box = this.list;
      const top = cur.offsetTop;
      if (top < box.scrollTop || top > box.scrollTop + box.clientHeight - 40) box.scrollTo({ top: Math.max(0, top - box.clientHeight / 2), behavior: 'smooth' });
    }

    this.paintControls();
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
