// how each side's clock ran down over the game, and where the time went
import { el, fmtSpan, short } from '/assets/board.js';

const NS = 'http://www.w3.org/2000/svg';
const W = 960, H = 220, PAD = { l: 44, r: 12, t: 12, b: 26 };
const TROUBLE = 5 * 60;   // under five minutes counts as time trouble

const svg = (tag, attrs = {}, cls) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (cls) n.setAttribute('class', cls);
  return n;
};

// "5400+30" or "40/5400+30:1800+30" -> 30
function increment(tc) {
  const m = String(tc || '').match(/\+(\d+)/);
  return m ? +m[1] : 0;
}

// per side: [{ply, clock, used}]
export function timeline(steps, headers = {}) {
  const inc = increment(headers.TimeControl);
  const sides = [[], []];
  steps.forEach((s, ply) => {
    if (s.clock == null) return;
    const side = sides[ply % 2];
    const prev = side[side.length - 1];
    const used = prev ? prev.clock + inc - s.clock : null;
    side.push({ ply, clock: s.clock, used: used != null && used >= 0 ? used : null });
  });
  return sides;
}

function summary(sides, names) {
  const out = [];
  let think = null;
  sides.forEach((side, c) => side.forEach(p => {
    if (p.used != null && (!think || p.used > think.used)) think = { ...p, c };
  }));
  if (think && think.used >= 60) out.push(`Longest think: ${fmtSpan(think.used)} by ${names[think.c]} on move ${Math.floor(think.ply / 2) + 1}`);
  sides.forEach((side, c) => {
    const low = side.filter(p => p.clock < TROUBLE);
    if (low.length) out.push(`${names[c]}: ${low.length} ${low.length === 1 ? 'move' : 'moves'} with under 5 minutes, first on move ${Math.floor(low[0].ply / 2) + 1}`);
  });
  if (!out.length) out.push('No one got into time trouble');
  return out;
}

export class ClockChart {
  constructor(host, onPick) {
    this.host = host;
    this.onPick = onPick;
    this.count = -1;
  }

  // draws again only when new clocks come in; the marker moves every time
  show(index, game) {
    const withClock = game.steps.filter(s => s.clock != null).length;
    if (withClock !== this.count) {
      this.count = withClock;
      this.draw(game);
    }
    if (this.marker) {
      const x = this.x(Math.max(0, index - 1));
      this.marker.setAttribute('x1', x);
      this.marker.setAttribute('x2', x);
      this.marker.setAttribute('visibility', index ? 'visible' : 'hidden');
    }
  }

  draw(game) {
    const sides = timeline(game.steps, game.headers);
    if (sides[0].length + sides[1].length < 6) { this.host.hidden = true; this.marker = null; return; }
    const plies = Math.max(game.steps.length - 1, 1);
    const top = Math.max(...sides.flat().map(p => p.clock), TROUBLE * 2);
    const x = ply => PAD.l + (W - PAD.l - PAD.r) * ply / plies;
    const y = secs => PAD.t + (H - PAD.t - PAD.b) * (1 - secs / top);
    this.x = x;

    const chart = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Time left on each clock, move by move' }, 'ck-svg');
    chart.append(svg('rect', { x: PAD.l, y: y(TROUBLE), width: W - PAD.l - PAD.r, height: y(0) - y(TROUBLE) }, 'ck-danger'));
    // hour/half-hour lines, labelled in minutes
    const stepMin = top > 7200 ? 60 : top > 2400 ? 30 : top > 900 ? 10 : 5;
    for (let m = 0; m * 60 <= top; m += stepMin) {
      chart.append(svg('line', { x1: PAD.l, x2: W - PAD.r, y1: y(m * 60), y2: y(m * 60) }, 'ck-grid'));
      const t = svg('text', { x: PAD.l - 8, y: y(m * 60) + 4, 'text-anchor': 'end' }, 'ck-label');
      t.textContent = m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}` : `${m}m`;
      chart.append(t);
    }
    const moves = Math.ceil(game.steps.length / 2);
    const every = moves > 80 ? 20 : moves > 30 ? 10 : 5;
    for (let mv = every; mv <= moves; mv += every) {
      const t = svg('text', { x: x((mv - 1) * 2), y: H - 8, 'text-anchor': 'middle' }, 'ck-label');
      t.textContent = mv;
      chart.append(t);
    }
    sides.forEach((side, c) => {
      if (side.length < 2) return;
      chart.append(svg('polyline', { points: side.map(p => `${x(p.ply).toFixed(1)},${y(p.clock).toFixed(1)}`).join(' ') }, c ? 'ck-line ck-black' : 'ck-line ck-white'));
    });
    this.marker = svg('line', { x1: 0, x2: 0, y1: PAD.t, y2: H - PAD.b, visibility: 'hidden' }, 'ck-now');
    chart.append(this.marker);
    chart.addEventListener('click', e => {
      const box = chart.getBoundingClientRect();
      const px = (e.clientX - box.left) * W / box.width;
      const ply = Math.round((px - PAD.l) / (W - PAD.l - PAD.r) * plies);
      if (ply >= 0 && ply <= plies) this.onPick(ply + 1);
    });

    const names = [short(game.headers.White) || 'White', short(game.headers.Black) || 'Black'];
    const key = el('div', 'ck-key');
    key.append(el('span', 'ck-sw ck-sw-white'), el('span', null, names[0]), el('span', 'ck-sw ck-sw-black'), el('span', null, names[1]));
    const notes = el('ul', 'ck-notes');
    notes.append(...summary(sides, names).map(t => el('li', null, t)));
    const head = el('div', 'ck-head');
    head.append(el('h2', 'panel-title', 'Clock'), key);
    this.host.replaceChildren(head, chart, notes);
    this.host.hidden = false;
  }
}
