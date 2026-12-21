// paging in place and full last rows, shared by the pages
import { el } from '/assets/board.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const spots = new Map();   // page we were on, by key, so a refresh keeps it

const arrow = d => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`;

// how many columns a grid has right now
// auto-fit folds empty tracks to 0px, so only count the ones with width
export const colsOf = grid => getComputedStyle(grid).gridTemplateColumns.split(' ').filter(v => parseFloat(v) > 0).length || 1;

// stretch the last row so a short row never leaves a gap
export function fillRows(grid) {
  const fit = () => {
    if (!grid.offsetWidth) return;
    const items = [...grid.children].filter(x => !x.classList.contains('extra') && !x.hidden);
    items.forEach(x => { x.style.gridColumn = ''; });
    const cols = colsOf(grid);
    const rem = items.length % cols;
    if (!rem || cols < 2) return;
    const last = items.slice(-rem);
    const base = Math.floor(cols / rem);
    let left = cols % rem;
    for (const x of last) {
      const span = base + (left > 0 ? 1 : 0);
      left--;
      x.style.gridColumn = `span ${span}`;
    }
  };
  if (!grid._fill) {
    grid._fill = fit;
    new ResizeObserver(() => grid._fill()).observe(grid);
  }
  fit();
  return grid;
}

// page a list in place: ‹ 1–8 of N ›
// box holds the items (a grid, a list, or a table box whose tbody rows are the items)
// per is a fixed count, rows pages a grid by whole rows at its current width;
// cols can name the column count when the page lays its own rows out, onShow runs after each turn,
// hold keeps the first page's height so the card never jumps
export function pager(box, { per = 10, rows = 0, key = '', fill = false, cols = null, onShow = null, hold: keep = true } = {}) {
  const host = box.querySelector('tbody') || box;
  const items = () => [...host.children].filter(x => !x.classList.contains('pg-tail'));
  const size = () => rows ? (cols ? cols() : colsOf(host)) * rows : per;
  let n = size();
  let at = key ? spots.get(key) || 0 : 0;
  const pg = el('div', 'pager');
  pg.innerHTML = `<button type="button" aria-label="Previous">${arrow('M10 3 5 8l5 5')}</button><span class="pg-at"></span><span class="pg-of"></span><button type="button" aria-label="Next">${arrow('m6 3 5 5-5 5')}</button>`;
  const [prev, next] = pg.querySelectorAll('button');

  const show = (step = 0) => {
    const list = items();
    const pages = Math.max(1, Math.ceil(list.length / n));
    at = Math.min(pages - 1, Math.max(0, at));
    if (key) spots.set(key, at);
    let k = 0;
    list.forEach((x, i) => {
      const on = i >= at * n && i < (at + 1) * n;
      x.classList.toggle('extra', !on);
      for (let t = x.nextElementSibling; t && t.classList.contains('pg-tail'); t = t.nextElementSibling) t.classList.toggle('extra', !on);
      x.classList.remove('pgn', 'pgp');
      if (on && step && !calm) { void x.offsetWidth; x.classList.add(step > 0 ? 'pgn' : 'pgp'); x.style.setProperty('--k', k++); }
    });
    pg.hidden = list.length <= n;
    prev.disabled = at === 0;
    next.disabled = at >= pages - 1;
    pg.querySelector('.pg-at').textContent = `${at * n + 1}–${Math.min(list.length, (at + 1) * n)}`;
    pg.querySelector('.pg-of').textContent = `of ${list.length}`;
    if (fill) fillRows(host);
    onShow?.();
  };
  const hold = () => {
    // the first page sets the height, so the card never jumps
    if (keep && !box.dataset.fixed && at === 0) { box.style.minHeight = box.offsetHeight + 'px'; box.dataset.fixed = 1; }
  };
  const turn = step => { hold(); at += step; show(step); };
  prev.addEventListener('click', () => turn(-1));
  next.addEventListener('click', () => turn(1));
  let ro = null;
  pg.stop = () => ro?.disconnect();
  if (rows) {
    ro = new ResizeObserver(() => {
      if (!host.offsetWidth) return;
      const m = size();
      if (m === n) return;
      n = m; at = 0;
      box.style.minHeight = ''; delete box.dataset.fixed;
      show();
    });
    ro.observe(host);
  }
  pg.refresh = () => show();
  show();
  // a refresh that lands past page one still keeps the first page's height
  if (keep && at > 0) requestAnimationFrame(() => { if (!box.dataset.fixed) { const was = at; at = 0; show(); box.style.minHeight = box.offsetHeight + 'px'; box.dataset.fixed = 1; at = was; show(); } });
  return pg;
}

// one card, a tab per part: [[label, node], ...]
export function tabs(parts, { key = '', onPick } = {}) {
  const card = el('div', 'tabs-card');
  const bar = el('div', 'tabs-bar');
  bar.setAttribute('role', 'tablist');
  const panes = el('div', 'tabs-panes');
  const start = Math.max(0, parts.findIndex(([label]) => label === spots.get('tab:' + key)));
  parts.forEach(([label, node], i) => {
    const b = el('button', i === start ? 'on' : '', label);
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', i === start);
    const pane = el('div', 'tabs-pane' + (i === start ? '' : ' hide'));
    pane.setAttribute('role', 'tabpanel');
    pane.append(node);
    b.addEventListener('click', () => {
      bar.querySelectorAll('button').forEach((x, j) => { x.classList.toggle('on', j === i); x.setAttribute('aria-selected', j === i); });
      panes.querySelectorAll('.tabs-pane').forEach((x, j) => x.classList.toggle('hide', j !== i));
      if (key) spots.set('tab:' + key, label);
      onPick?.(label);
    });
    bar.append(b);
    panes.append(pane);
  });
  card.append(bar, panes);
  return card;
}
