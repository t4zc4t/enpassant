// live top chess from Lichess broadcasts: the big board up top, the other live games below
import { Chess } from '/assets/vendor/chess.js';

const API = 'https://lichess.org/api/broadcast';
const FILES = 'abcdefgh';
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = text;
  return n;
};

// "Carlsen, Magnus" -> "Magnus Carlsen"
const nice = name => {
  const [last, first] = String(name || '?').split(', ');
  return first ? first + ' ' + last : last;
};
// "Sindarov, Javokhir" -> "Sindarov", "Gukesh D" -> "Gukesh"
const short = name => {
  const s = String(name || '?');
  return s.includes(', ') ? s.split(', ')[0] : s.split(' ')[0];
};
const human = b => !/tcec|computer|engine|bot/i.test(b.tour.name);
const title = b => b.tour.name.split(' | ')[0];
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function get(url, type = 'json') {
  const r = await fetch(url, { headers: { Accept: type === 'json' ? 'application/json' : 'application/x-chess-pgn' } });
  if (!r.ok) throw new Error(r.status);
  return type === 'json' ? r.json() : r.text();
}

function fmtClock(secs) {
  if (secs == null || isNaN(secs)) return '';
  const s = Math.max(0, Math.floor(secs));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}

function untilText(t) {
  const s = Math.max(0, Math.floor((t - Date.now()) / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m ${String(s % 60).padStart(2, '0')}s`;
}

// FIDE's own formula; K is 10 at 2400 and up, 20 below (juniors get 40, which we can't see here)
function ratingChange(mine, theirs, score) {
  if (!mine || !theirs) return null;
  const diff = Math.max(-400, Math.min(400, theirs - mine));
  const expected = 1 / (1 + Math.pow(10, diff / 400));
  const k = mine >= 2400 ? 10 : 20;
  return k * (score - expected);
}

/* ---------------- board ---------------- */

class Board {
  constructor(host, { coords = false } = {}) {
    this.root = el('div', 'bd');
    this.squares = el('div', 'bd-sq');
    for (let i = 0; i < 64; i++) {
      const x = i % 8, y = Math.floor(i / 8);
      const s = el('span', (x + y) % 2 ? 'dk' : 'lt');
      if (coords && x === 0) s.append(el('i', 'rk', String(8 - y)));
      if (coords && y === 7) s.append(el('i', 'fl', FILES[x]));
      this.squares.append(s);
    }
    this.layer = el('div', 'bd-pc');
    this.root.append(this.squares, this.layer);
    host.append(this.root);
    this.fen = null;
  }

  static xy(square) { return [FILES.indexOf(square[0]), 8 - Number(square[1])]; }

  mark(from, to) {
    this.squares.querySelectorAll('.from, .to').forEach(s => s.classList.remove('from', 'to'));
    if (!from || !to) return;
    const [fx, fy] = Board.xy(from), [tx, ty] = Board.xy(to);
    this.squares.children[fy * 8 + fx].classList.add('from');
    this.squares.children[ty * 8 + tx].classList.add('to');
  }

  pieces(fen) {
    const out = [];
    fen.split(' ')[0].split('/').forEach((row, y) => {
      let x = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) { x += Number(ch); continue; }
        const white = ch === ch.toUpperCase();
        out.push({ sq: FILES[x] + (8 - y), code: (white ? 'w' : 'b') + ch.toUpperCase() });
        x++;
      }
    });
    return out;
  }

  piece(code, sq) {
    const img = el('img', 'pc');
    img.src = `/assets/pieces/${code}.svg`;
    img.alt = '';
    img.draggable = false;
    const [x, y] = Board.xy(sq);
    img.style.setProperty('--x', x);
    img.style.setProperty('--y', y);
    return img;
  }

  // draws a position; with a move it slides the piece (and the rook when castling) in from where it was
  set(fen, move) {
    const before = this.fen ? new Map(this.pieces(this.fen).map(p => [p.sq, p.code])) : null;
    const slides = new Map();
    if (move && before) {
      slides.set(move.to, move.from);
      if (/k/i.test(move.piece || '') && Math.abs(FILES.indexOf(move.from[0]) - FILES.indexOf(move.to[0])) === 2) {
        const rank = move.from[1];
        const kingside = move.to[0] === 'g';
        slides.set((kingside ? 'f' : 'd') + rank, (kingside ? 'h' : 'a') + rank);
      }
    }
    const nodes = this.pieces(fen).map(p => {
      const img = this.piece(p.code, p.sq);
      const from = slides.get(p.sq);
      if (from) {
        const [fx, fy] = Board.xy(from), [x, y] = Board.xy(p.sq);
        img.style.transform = `translate(${(fx - x) * 100}%, ${(fy - y) * 100}%)`;
        img.classList.add('lift');
        requestAnimationFrame(() => requestAnimationFrame(() => {
          img.classList.add('glide');
          img.style.transform = '';
        }));
      }
      return img;
    });
    // a taken piece fades out instead of vanishing
    if (move && before && move.captured) {
      const sq = move.flags && move.flags.includes('e') ? move.to[0] + move.from[1] : move.to;
      const code = before.get(sq);
      if (code) {
        const ghost = this.piece(code, sq);
        ghost.classList.add('gone');
        nodes.unshift(ghost);
      }
    }
    this.layer.replaceChildren(...nodes);
    this.mark(move && move.from, move && move.to);
    if (move) {
      this.root.classList.remove('landed');
      void this.root.offsetWidth;
      this.root.classList.add('landed');
    }
    this.fen = fen;
  }
}

/* ---------------- the big board ---------------- */

const stage = document.getElementById('stage');

function readGame(pgn) {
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

const firstGame = pgn => pgn.split(/\n\n(?=\[Event )/)[0];

const S = { info: null, mode: null, game: null, index: 0, board: null, nextAt: null, nextName: null, roundId: null, token: null };

const q = sel => stage.querySelector(sel);

function fillPlayer(row, name, titleText, rating) {
  row.querySelector('.sp-title').textContent = titleText || '';
  row.querySelector('.sp-name').textContent = nice(name);
  row.querySelector('.sp-rating').textContent = rating || '';
}

function showGame() {
  const h = S.game.headers;
  q('.stage-title').textContent = `${short(h.White)} vs ${short(h.Black)}`;
  q('.stage-opening').textContent = h.Opening || '';
  fillPlayer(q('.stage-player.bottom'), h.White, h.WhiteTitle, h.WhiteElo);
  fillPlayer(q('.stage-player.top'), h.Black, h.BlackTitle, h.BlackElo);
}

function showMove() {
  const steps = S.game ? S.game.steps : [];
  const i = S.index;
  let wc = null, bc = null;
  for (let j = 0; j < i; j++) { if (j % 2 === 0) wc = steps[j].clock; else bc = steps[j].clock; }
  q('.stage-player.bottom .sp-clock').textContent = fmtClock(wc);
  q('.stage-player.top .sp-clock').textContent = fmtClock(bc);
  const whiteToMove = i % 2 === 0;
  q('.stage-player.bottom').classList.toggle('turn', whiteToMove);
  q('.stage-player.top').classList.toggle('turn', !whiteToMove);
  // the last few moves, newest last, starting on a white move
  let from = Math.max(0, i - 8);
  if (from % 2) from -= 1;
  const items = [];
  for (let j = from; j < i; j++) {
    const li = el('li', j === i - 1 ? 'now' : '');
    if (j % 2 === 0) li.append(el('b', '', `${j / 2 + 1}.`));
    li.append(steps[j].move.san);
    items.push(li);
  }
  q('.stage-moves').replaceChildren(...items);
  q('.stage-progress span').style.width = steps.length ? `${(i / steps.length) * 100}%` : '0';
}

function statusLine() {
  const box = q('.stage-status');
  if (S.mode === 'live') {
    box.replaceChildren(el('span', 'tag live', 'Live'), el('span', '', `${S.info.round.name} · move ${Math.max(1, Math.ceil(S.index / 2))}`));
    return;
  }
  const parts = [];
  if (S.game) {
    const h = S.game.headers;
    const word = h.Result === '1-0' ? `${short(h.White)} won` : h.Result === '0-1' ? `${short(h.Black)} won` : 'drawn';
    parts.push(el('span', 'tag', 'Replay'), el('span', '', `${S.lastName || 'Last game'}, ${word}`));
  }
  if (S.nextAt) {
    const when = new Date(S.nextAt).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
    const next = el('span', 'next');
    next.append(`${S.nextName || 'Next game'} in `, el('b', 'count mono', untilText(S.nextAt)), ` · ${when}`);
    parts.push(next);
  }
  box.replaceChildren(...parts);
}

async function replayLoop(token) {
  // plays the last game through, rests on the final position, then starts over
  while (S.token === token) {
    S.index = 0;
    S.board.set(START);
    S.board.mark();
    showMove();
    await sleep(1500);
    for (let i = 0; i < S.game.steps.length && S.token === token; i++) {
      if (document.hidden) { await sleep(1000); i--; continue; }
      const step = S.game.steps[i];
      S.board.set(step.fen, step.move);
      S.index = i + 1;
      showMove();
      await sleep(i < 12 ? 850 : 1250);
    }
    await sleep(6000);
  }
}

async function followLive(token, first) {
  const pgn = await get(`${API}/round/${S.roundId}.pgn`, 'pgn');
  const game = readGame(firstGame(pgn));
  const known = first ? Math.max(0, game.steps.length - 12) : (S.game ? S.game.steps.length : 0);
  S.game = game;
  showGame();
  if (first) S.board.set(known ? game.steps[known - 1].fen : START);
  for (let i = known; i < game.steps.length && S.token === token; i++) {
    S.board.set(game.steps[i].fen, game.steps[i].move);
    S.index = i + 1;
    showMove();
    await sleep(first ? 420 : 650);
  }
  if (!game.steps.length) { S.index = 0; showMove(); }
  statusLine();
}

async function startStage(top) {
  const active = (top.active || []).filter(b => b.round && human(b));
  active.sort((a, b) => (b.tour.tier || 0) - (a.tour.tier || 0));
  const big = active.find(b => /world chess championship|candidates/i.test(b.tour.name))
    || active.find(b => b.round.ongoing) || active[0];
  if (!big) { stage.classList.add('ready', 'quiet'); return; }
  S.info = big;
  S.token = Symbol('stage');
  const token = S.token;
  const ev = q('.stage-event');
  ev.textContent = title(big);
  ev.href = big.round.url;
  if (!S.board) S.board = new Board(q('.stage-board'), { coords: true });

  if (big.round.ongoing) {
    S.mode = 'live';
    S.roundId = big.round.id;
    S.game = null;
    stage.classList.add('ready', 'is-live');
    await followLive(token, true);
    const poll = async () => {
      if (S.token !== token) return;
      if (!document.hidden) { try { await followLive(token, false); } catch (err) { /* next time */ } }
      setTimeout(poll, 8000);
    };
    setTimeout(poll, 8000);
    return;
  }

  // between games: replay the last finished one and count down to the next
  S.mode = 'replay';
  const tour = await get(`${API}/${big.tour.id}`);
  const rounds = tour.rounds || [];
  const done = rounds.filter(r => r.finished);
  const next = rounds.find(r => !r.finished && r.startsAt);
  S.nextAt = next ? next.startsAt : null;
  S.nextName = next ? next.name : null;
  if (!done.length) {
    S.board.set(START);
    q('.stage-title').textContent = title(big);
    statusLine();
    stage.classList.add('ready');
    return;
  }
  const last = done[done.length - 1];
  S.lastName = last.name;
  S.game = readGame(firstGame(await get(`${API}/round/${last.id}.pgn`, 'pgn')));
  showGame();
  statusLine();
  stage.classList.add('ready');
  replayLoop(token);
  // when the next game is due, start again so the board goes live
  if (S.nextAt) {
    const wait = Math.max(60000, S.nextAt - Date.now() + 90000);
    if (wait < 2 ** 31) setTimeout(() => { if (S.token === token) get(`${API}/top`).then(startStage).catch(() => {}); }, wait);
  }
}

setInterval(() => {
  const c = stage && stage.querySelector('.stage-status .count');
  if (c && S.nextAt) c.textContent = untilText(S.nextAt);
}, 1000);

/* ---------------- the other live games ---------------- */

const grid = document.getElementById('live');
const G = { rounds: [], games: new Map(), fetchedAt: 0, cards: new Map() };

function remaining(g, side) {
  const p = g.players && g.players[side];
  if (!p || p.clock == null) return null;
  let secs = p.clock / 100;
  const toMove = (g.fen || '').split(' ')[1] === 'b' ? 1 : 0;
  if (g.status === '*' && toMove === side) secs -= (g.thinkTime || 0) + (Date.now() - G.fetchedAt) / 1000;
  return Math.max(0, secs);
}

function playerRow(side) {
  const row = el('div', 'gp');
  row.dataset.side = side;
  row.append(el('span', 'gp-title'), el('span', 'gp-name'), el('span', 'gp-rating mono'), el('span', 'gp-delta mono'), el('span', 'gp-clock mono'));
  return row;
}

function makeCard(g) {
  const c = el('article', 'gcard');
  const head = el('a', 'gcard-head');
  head.href = g.info.round.url;
  head.target = '_blank';
  head.rel = 'noopener';
  head.append(el('span', 'gcard-event', title(g.info)), el('span', 'gcard-round', g.info.round.name));
  const boardBox = el('div', 'gcard-board');
  c.append(head, playerRow(1), boardBox, playerRow(0));
  return { el: c, board: new Board(boardBox), fen: null };
}

function fillCard(card, g) {
  const live = g.status === '*';
  card.el.classList.toggle('is-live', live);
  const toMove = (g.fen || '').split(' ')[1] === 'b' ? 1 : 0;
  card.el.querySelectorAll('.gp').forEach(row => {
    const side = Number(row.dataset.side);
    const p = (g.players || [])[side] || {};
    const other = (g.players || [])[1 - side] || {};
    row.querySelector('.gp-title').textContent = p.title || '';
    row.querySelector('.gp-name').textContent = nice(p.name);
    const rating = row.querySelector('.gp-rating');
    rating.textContent = p.rating || '';
    rating.title = p.fed || '';
    const delta = row.querySelector('.gp-delta');
    const clock = row.querySelector('.gp-clock');
    if (!live && g.status) {
      const res = g.status.split('-')[side];
      const score = res === '1' ? 1 : res === '0' ? 0 : 0.5;
      const ch = ratingChange(p.rating, other.rating, score);
      delta.textContent = ch == null ? '' : (ch >= 0 ? '+' : '−') + Math.abs(ch).toFixed(1);
      delta.title = 'Rating change, worked out with FIDE\'s formula';
      delta.className = 'gp-delta mono ' + (ch > 0.05 ? 'up' : ch < -0.05 ? 'down' : '');
      clock.textContent = res;
      clock.classList.add('res');
    } else {
      delta.textContent = '';
      clock.classList.remove('res');
      clock.textContent = fmtClock(remaining(g, side));
    }
    row.classList.toggle('turn', live && toMove === side);
  });
  if (card.fen !== g.fen) {
    let move = null;
    if (card.fen && g.lastMove && g.lastMove.length >= 4) {
      const prev = new Map(card.board.pieces(card.fen).map(p => [p.sq, p.code]));
      move = { from: g.lastMove.slice(0, 2), to: g.lastMove.slice(2, 4) };
      move.piece = (prev.get(move.from) || ' ')[1];
      move.captured = prev.has(move.to);
    }
    card.board.set(g.fen || START, move);
    if (!move && g.lastMove && g.lastMove.length >= 4) card.board.mark(g.lastMove.slice(0, 2), g.lastMove.slice(2, 4));
    card.fen = g.fen;
  }
}

async function pullGrid() {
  const results = await Promise.allSettled(G.rounds.map(b => get(`${API}/${b.tour.slug}/${b.round.slug}/${b.round.id}`)));
  G.games.clear();
  results.forEach((res, i) => {
    if (res.status !== 'fulfilled') return;
    res.value.games.forEach(g => { if (g.fen) G.games.set(g.id, { ...g, info: G.rounds[i] }); });
  });
  G.fetchedAt = Date.now();
}

function drawGrid() {
  const max = Number(grid.dataset.boards || 6);
  const list = [...G.games.values()].sort((a, b) =>
    ((b.info.tour.tier || 0) - (a.info.tour.tier || 0)) || ((b.status === '*') - (a.status === '*'))).slice(0, max);
  const wanted = new Set(list.map(g => g.id));
  for (const id of [...G.cards.keys()]) if (!wanted.has(id)) G.cards.delete(id);
  const nodes = list.map(g => {
    let card = G.cards.get(g.id);
    if (!card) { card = makeCard(g); G.cards.set(g.id, card); }
    fillCard(card, g);
    return card.el;
  });
  grid.querySelector('.live-grid').replaceChildren(...nodes);
  const n = list.filter(g => g.status === '*').length;
  grid.querySelector('.live-note').textContent = !list.length
    ? 'No other top games on right now.'
    : n ? `${n} ${n === 1 ? 'game' : 'games'} in play right now` : "Today's finished games, with each player's rating change";
  grid.classList.add('ready');
}

function pickRounds(top) {
  const active = (top.active || []).filter(b => b.round && b.round.ongoing && human(b) && (b.tour.tier || 0) >= 3);
  active.sort((a, b) => (b.tour.tier || 0) - (a.tour.tier || 0));
  G.rounds = active.filter(b => !S.info || b.round.id !== S.info.round.id).slice(0, 4);
}

let lastTop = 0;
async function gridLoop(top) {
  try {
    if (!top && Date.now() - lastTop > 120000) top = await get(`${API}/top`);
    if (top) { pickRounds(top); lastTop = Date.now(); }
    await pullGrid();
    drawGrid();
  } catch (e) {
    if (!grid.classList.contains('ready')) {
      grid.querySelector('.live-note').textContent = "Couldn't reach Lichess just now, trying again shortly.";
      grid.classList.add('ready');
    }
  }
}

/* ---------------- start ---------------- */

(async () => {
  let top = null;
  try { top = await get(`${API}/top`); } catch (e) { /* handled below */ }
  if (stage) {
    if (top) startStage(top).catch(() => stage.classList.add('ready', 'quiet'));
    else stage.classList.add('ready', 'quiet');
  }
  if (grid) {
    await gridLoop(top || undefined);
    setInterval(() => { if (!document.hidden) gridLoop(); }, 10000);
    setInterval(() => {
      G.cards.forEach((card, id) => {
        const g = G.games.get(id);
        if (!g || g.status !== '*') return;
        card.el.querySelectorAll('.gp').forEach(row => {
          row.querySelector('.gp-clock').textContent = fmtClock(remaining(g, Number(row.dataset.side)));
        });
      });
    }, 1000);
  }
})();
