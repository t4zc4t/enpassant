// shared loaders for the saved games and the player list, plus the small helpers the pages share
import { el } from '/assets/board.js';

const cache = {};
const json = url => cache[url] || (cache[url] = fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }));

export const TC = { standard: 'Standard', rapid: 'Rapid', blitz: 'Blitz' };

// every saved game, newest first, with its event attached
export async function loadGames() {
  const index = await json('/data/games/index.json');
  const months = await Promise.all(index.months.map(m => json(`/data/games/${m}.json`)));
  const events = {};
  const games = [];
  for (const m of months) {
    Object.assign(events, m.events);
    games.push(...m.games);
  }
  for (const g of games) g.ev = events[g.t] || { name: '?' };
  games.sort((a, b) => (b.d || '').localeCompare(a.d || ''));
  return { since: index.since, events, games };
}

export async function loadPlayers() {
  const [p, r] = await Promise.all([json('/data/players.json'), json('/data/rankings.json').catch(() => null)]);
  const byId = new Map(p.players.map(x => [x.id, x]));
  // world rank in each time control, when they're in the top 100
  if (r) for (const tc of Object.keys(TC)) for (const row of r.lists[tc].open) {
    const x = byId.get(row.id);
    if (x) (x.rank ||= {})[tc] = row.rank;
  }
  return { period: p.period, list: p.players, byId };
}

// "Carlsen, Magnus" -> "Magnus Carlsen"
export const display = name => {
  const [last, first] = String(name || '?').split(', ');
  return first ? `${first} ${last}` : last;
};

export const score = res => res === '1-0' ? [1, 0] : res === '0-1' ? [0, 1] : [0.5, 0.5];
export const pts = x => (x % 1 ? (Math.floor(x) ? Math.floor(x) : '') + '½' : String(x));
export const moves = g => Math.ceil(g.p / 2);
export const gameHref = g => `/game?round=${encodeURIComponent(g.r)}&game=${encodeURIComponent(g.g)}`;
export const playerHref = id => `/players?id=${id}`;
export const eventShort = name => String(name).split(' | ')[0];

export function fmtDate(d) {
  if (!d) return '';
  const [y, m, day] = d.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

// the earliest day in the saved games, "4 November 2026"
export function firstDay(games) {
  const d = games.reduce((m, g) => (g.d && g.d < m ? g.d : m), '9999');
  if (d === '9999') return '';
  const [y, mo, day] = d.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, day)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function monthName(m) {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

// a player's side of a game: who they faced, colour, their score
export function side(g, id) {
  const white = g.wi === id;
  const [ws, bs] = score(g.res);
  return {
    white, me: white ? g.w : g.b, them: white ? g.b : g.w, themId: white ? g.bi : g.wi,
    mine: white ? g.we : g.be, theirs: white ? g.be : g.we, theirTitle: white ? g.bt : g.wt,
    score: white ? ws : bs,
  };
}

export function nameCell(title, name, href) {
  const td = el('td', 'who');
  td.append(el('span', 'ttl', title || ''));
  if (href) {
    const a = el('a', 'dlink', name);
    a.href = href;
    td.append(a);
  } else td.append(document.createTextNode(name));
  return td;
}

export function chips(host, items, current, onPick, label) {
  host.replaceChildren();
  host.setAttribute('role', 'group');
  if (label) host.setAttribute('aria-label', label);
  for (const [value, text] of items) {
    const b = el('button', 'chip' + (value === current ? ' on' : ''), text);
    b.type = 'button';
    b.setAttribute('aria-pressed', value === current);
    b.addEventListener('click', () => {
      host.querySelectorAll('.chip').forEach(c => { c.classList.remove('on'); c.setAttribute('aria-pressed', 'false'); });
      b.classList.add('on');
      b.setAttribute('aria-pressed', 'true');
      onPick(value);
    });
    host.append(b);
  }
}

export function setParam(key, value) {
  const q = new URLSearchParams(location.search);
  if (value === null || value === undefined || value === '') q.delete(key); else q.set(key, value);
  history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : ''));
}

// a search box over the player list; calls onPick(player)
export function playerSearch(host, people, onPick, placeholder = 'Find a player') {
  const box = el('div', 'find');
  const input = el('input', 'find-input');
  input.type = 'search';
  input.placeholder = placeholder;
  input.setAttribute('aria-label', placeholder);
  input.autocomplete = 'off';
  const list = el('div', 'find-list');
  list.hidden = true;
  box.append(input, list);
  host.append(box);
  const fold = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  for (const p of people.list) p.key ||= fold(p.name);
  const close = () => { list.hidden = true; };
  input.addEventListener('input', () => {
    const q = fold(input.value.trim());
    if (q.length < 2) return close();
    const words = q.split(/\s+/);
    const hits = people.list.filter(p => words.every(w => p.key.includes(w))).slice(0, 8);
    list.replaceChildren(...hits.map(p => {
      const b = el('button', 'find-hit');
      b.type = 'button';
      if (p.title) b.append(el('span', 'ttl', p.title));
      b.append(el('span', 'find-name', p.name), el('span', 'find-meta mono', `${p.fed} · ${p.standard || '–'}`));
      b.addEventListener('click', () => { input.value = ''; close(); onPick(p); });
      return b;
    }));
    if (!hits.length) list.append(el('p', 'find-none', 'No one by that name in our list'));
    list.hidden = false;
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') close();
    if (e.key === 'Enter') list.querySelector('.find-hit')?.click();
    if (e.key === 'ArrowDown') { e.preventDefault(); list.querySelector('.find-hit')?.focus(); }
  });
  list.addEventListener('keydown', e => {
    const items = [...list.querySelectorAll('.find-hit')];
    const i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[Math.min(i + 1, items.length - 1)]?.focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); (i > 0 ? items[i - 1] : input).focus(); }
    if (e.key === 'Escape') { close(); input.focus(); }
  });
  document.addEventListener('click', e => { if (!box.contains(e.target)) close(); });
  return input;
}

export function table(head, rows, cls = '') {
  const box = el('div', 'table-box');
  const t = el('table', cls);
  const tr = el('tr');
  for (const [text, num] of head) {
    const th = el('th', num ? 'num' : '', text);
    th.scope = 'col';
    tr.append(th);
  }
  const thead = el('thead');
  thead.append(tr);
  const tbody = el('tbody');
  tbody.append(...rows);
  t.append(thead, tbody);
  box.append(t);
  return box;
}

export const td = (cls, text) => el('td', cls, text);

export function select(label, options, value, onChange) {
  const wrap = el('label', 'pick');
  wrap.append(el('span', 'sr', label));
  const s = el('select', 'pick-select');
  for (const [v, t] of options) {
    const o = el('option', null, t);
    o.value = v;
    if (v === value) o.selected = true;
    s.append(o);
  }
  s.addEventListener('change', () => onChange(s.value));
  wrap.append(s);
  return wrap;
}

// a player's games and how they went
export function form(list) {
  const w = list.filter(x => x.score === 1).length;
  const l = list.filter(x => x.score === 0).length;
  const d = list.length - w - l;
  const rated = list.filter(x => x.theirs);
  const perf = rated.length ? Math.round(rated.reduce((s, x) => s + x.theirs, 0) / rated.length +
    400 * (rated.filter(x => x.score === 1).length - rated.filter(x => x.score === 0).length) / rated.length) : null;
  return { w, d, l, points: w + d / 2, games: list.length, perf };
}

export function gamesOf(games, id) {
  return games.filter(g => g.wi === id || g.bi === id).map(g => ({ g, ...side(g, id) }));
}
