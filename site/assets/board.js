// the board and the small helpers every live page shares
import { expected, ruleK } from '/assets/rating.js';
export const API = 'https://lichess.org/api';
export const FILES = 'abcdefgh';
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = text;
  return n;
};

// "Carlsen, Magnus" -> "Magnus Carlsen"
export const nice = name => {
  const [last, first] = String(name || '?').split(', ');
  return first ? first + ' ' + last : last;
};
// "Sindarov, Javokhir" -> "Sindarov", "Gukesh D" -> "Gukesh"
export const short = name => {
  const s = String(name || '?');
  return s.includes(', ') ? s.split(', ')[0] : s.split(' ')[0];
};
export const human = b => !/tcec|computer|engine|bot/i.test(b.tour.name);
export const eventName = b => b.tour.name.split(' | ')[0];
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const gameLink = (roundId, gameId) => `/game?round=${encodeURIComponent(roundId)}&game=${encodeURIComponent(gameId)}`;

// a one-path icon
export function icon(d, size) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', d);
  svg.append(path);
  return svg;
}

const ID = /^[A-Za-z0-9]{8}$/;
export const isId = id => ID.test(id || '');

// anyone can make a study or a broadcast on Lichess, so only official events (the ones with a tier) open here
const official = d => { if (!d.tour?.tier) throw new Error('unknown'); return d; };
export async function roundData(id) {
  if (!isId(id)) throw new Error('unknown');
  return official(await get(`${API}/broadcast/-/-/${id}`));
}
export async function tourData(id) {
  if (!isId(id)) throw new Error('unknown');
  return official(await get(`${API}/broadcast/${id}`));
}

// links that come with the data only ever lead to Lichess
export const lichessLink = url => (/^https:\/\/lichess\.org\//.test(url || '') ? url : null);

export async function get(url, type = 'json') {
  const r = await fetch(url, { headers: { Accept: type === 'json' ? 'application/json' : 'application/x-chess-pgn' } });
  if (!r.ok) throw new Error(r.status);
  return type === 'json' ? r.json() : r.text();
}

export function fmtClock(secs) {
  if (secs == null || isNaN(secs)) return '';
  const s = Math.max(0, Math.floor(secs));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}

export function fmtSpan(secs) {
  const s = Math.max(0, Math.round(secs));
  const m = Math.floor(s / 60);
  return m ? `${m}m ${String(s % 60).padStart(2, '0')}s` : `${s}s`;
}

export function untilText(t) {
  const s = Math.max(0, Math.floor((t - Date.now()) / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m ${String(s % 60).padStart(2, '0')}s`;
}

// FIDE's own formula, with K from the rating and birth year
export function ratingChange(mine, theirs, score, tc = 'standard', born = null) {
  if (!mine || !theirs) return null;
  return ruleK(mine, born, tc) * (score - expected(mine, theirs, tc));
}

export class Board {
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
        out.push({ sq: FILES[x] + (8 - y), code: (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase() });
        x++;
      }
    });
    return out;
  }

  // the engine's suggestion, drawn as an arrow across the squares
  arrow(from, to) {
    if (this.arrowEl) this.arrowEl.remove();
    this.arrowEl = null;
    if (!from || !to) return;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'bd-arrow');
    svg.setAttribute('viewBox', '0 0 8 8');
    svg.setAttribute('aria-hidden', 'true');
    const [fx, fy] = Board.xy(from), [tx, ty] = Board.xy(to);
    const x1 = fx + .5, y1 = fy + .5, x2 = tx + .5, y2 = ty + .5;
    const len = Math.hypot(x2 - x1, y2 - y1);
    const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
    const head = 0.42, wide = 0.26;
    const bx = x2 - ux * head, by = y2 - uy * head;
    const line = document.createElementNS(ns, 'line');
    line.setAttribute('x1', x1); line.setAttribute('y1', y1);
    line.setAttribute('x2', bx); line.setAttribute('y2', by);
    const tip = document.createElementNS(ns, 'polygon');
    tip.setAttribute('points', `${x2},${y2} ${bx - uy * wide},${by + ux * wide} ${bx + uy * wide},${by - ux * wide}`);
    svg.append(line, tip);
    this.root.append(svg);
    this.arrowEl = svg;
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

  // draws a position; "slide" moves a piece in from the square it came from (the rook too when castling)
  set(fen, slide) {
    const before = this.fen ? new Map(this.pieces(this.fen).map(p => [p.sq, p.code])) : null;
    const slides = new Map();
    if (slide && before) {
      slides.set(slide.to, slide.from);
      if (slide.castle) slides.set(slide.castle.to, slide.castle.from);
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
    if (slide && before && slide.taken) {
      const code = before.get(slide.taken);
      if (code) {
        const ghost = this.piece(code, slide.taken);
        ghost.classList.add('gone');
        nodes.unshift(ghost);
      }
    }
    this.layer.replaceChildren(...nodes);
    if (slide && slide.flash !== false) {
      this.root.classList.remove('landed');
      void this.root.offsetWidth;
      this.root.classList.add('landed');
    }
    this.fen = fen;
  }
}

// turns a chess.js move into what the board needs to slide it forwards or backwards
export function slideFor(move, backwards = false) {
  let castle = null;
  if (move.flags.includes('k') || move.flags.includes('q')) {
    const rank = move.color === 'w' ? '1' : '8';
    castle = move.flags.includes('k') ? { from: 'h' + rank, to: 'f' + rank } : { from: 'a' + rank, to: 'd' + rank };
  }
  if (backwards) {
    return { from: move.to, to: move.from, castle: castle && { from: castle.to, to: castle.from }, flash: false };
  }
  let taken = null;
  if (move.captured) taken = move.flags.includes('e') ? move.to[0] + move.from[1] : move.to;
  return { from: move.from, to: move.to, castle, taken };
}
