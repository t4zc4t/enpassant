// the shared page frame: a row of stats under the title, a side rail of small charts
import { el } from '/assets/board.js';

// stats row in the page head: [{ k: label, v: value, s: small line }]
export function stats(items) {
  const host = document.querySelector('.page-head .stats');
  if (!host) return;
  host.replaceChildren(...items.map(({ k, v, s }) => {
    const t = el('div', 'stat');
    t.append(el('span', 'stat-k', k), el('span', 'stat-v mono', v ?? '–'), el('span', 'stat-s', s || ''));
    return t;
  }));
}

// one card in the side rail
export function card(title, body, foot) {
  const c = el('section', 'side-card');
  c.append(el('h3', 'side-h', title), body);
  // a chart that can stand taller takes the spare height, lists keep their size
  if (body?.classList?.contains('vcols')) c.classList.add('grow');
  if (foot) c.append(el('p', 'side-foot', foot));
  return c;
}

// fill the side rail, or hide it when a page has nothing for it
export function side(...cards) {
  const rail = document.querySelector('.split-side');
  if (!rail) return;
  const list = cards.filter(Boolean);
  rail.replaceChildren(...list);
  rail.closest('.split')?.classList.toggle('solo', !list.length);
}

// bars across: [[label, value, shown]]
export function bars(rows, { max } = {}) {
  const top = max || Math.max(1, ...rows.map(r => r[1]));
  const box = el('div', 'hbars');
  for (const [label, value, shown] of rows) {
    const r = el('div', 'hbar');
    r.append(el('span', 'hbar-k', label), el('span', 'hbar-v mono', shown ?? value));
    const b = el('span', 'hbar-b');
    b.style.setProperty('--w', (100 * value / top).toFixed(1) + '%');
    r.append(b);
    box.append(r);
  }
  return box;
}

// columns standing up, a small histogram: [[label, value, shown]]
export function columns(rows) {
  const top = Math.max(1, ...rows.map(r => r[1]));
  const box = el('div', 'vcols');
  for (const [label, value, shown] of rows) {
    const c = el('div', 'vcol');
    const b = el('span', 'vcol-b');
    b.style.setProperty('--h', (100 * value / top).toFixed(1) + '%');
    c.append(el('span', 'vcol-v mono', shown ?? value), b, el('span', 'vcol-k mono', label));
    box.append(c);
  }
  return box;
}

// one bar split into parts: [[label, value, cls]]
export function stack(parts) {
  const total = parts.reduce((s, p) => s + p[1], 0) || 1;
  const box = el('div', 'stack');
  const strip = el('div', 'stack-bar');
  const keys = el('div', 'stack-keys');
  for (const [label, value, cls] of parts) {
    const pct = Math.round(100 * value / total);
    const seg = el('span', 'stack-seg ' + (cls || ''));
    seg.style.flex = String(value || 0);
    strip.append(seg);
    const k = el('div', 'stack-key ' + (cls || ''));
    k.append(el('span', 'stack-dot'), el('span', 'stack-k', label), el('span', 'stack-v mono', pct + '%'));
    keys.append(k);
  }
  box.append(strip, keys);
  return box;
}

export const count = (list, key) => {
  const m = new Map();
  for (const x of list) { const k = key(x); if (k) m.set(k, (m.get(k) || 0) + 1); }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};

export const thousands = n => Number(n).toLocaleString('en-GB');
