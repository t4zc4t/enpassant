// live ratings: every player in the events on now, with what each finished round did to their FIDE rating
import { API, el, get, sleep, human, nice } from '/assets/board.js';
import { chips, table, td, setParam } from '/assets/data.js';
import { playerGames, settle } from '/assets/rating.js';

const page = document.getElementById('ratings');
const bar = page.querySelector('.data-bar');
const note = page.querySelector('.data-note');
const body = page.querySelector('.data-out');

const india = b => /\bIndia/i.test(b.tour.name) || /India/i.test(b.tour.info?.location || '') || /Kolkata|Calcutta/.test(b.tour.info?.timeZone || '');
const rated = b => !/960|freestyle/i.test(b.tour.name + ' ' + (b.tour.info?.format || ''));
const FOLLOW = b => human(b) && rated(b) && ((b.tour.tier || 0) >= 4 || india(b));
const started = b => b.round?.ongoing || b.round?.finished || b.roundToLink?.finished;
const POLL = 30000;
const SHORT = 50;
const VIEWS = [['all', 'All'], ['india', 'India']];

let view = new URLSearchParams(location.search).get('view') === 'india' ? 'india' : 'all';
const events = new Map();   // tour id -> { tour, tc, rounds, players }
const opened = new Set();   // rows showing their rounds

// one request at a time; on a 429 Lichess asks for a full minute's rest
let lastCall = 0;
async function call(url) {
  const wait = lastCall + 300 - Date.now();
  if (wait > 0) await sleep(wait);
  lastCall = Date.now();
  try { return await get(url); } catch (e) {
    if (String(e.message) !== '429') throw e;
    note.textContent = 'Lichess asked us to slow down, back in a minute';
    await sleep(60000);
    lastCall = Date.now();
    return get(url);
  }
}

// finished rounds never change, so the browser keeps them for a month
const KEEP = 30 * 86400000;
function cached(id) {
  try {
    const x = JSON.parse(localStorage.getItem('ep-rd-' + id));
    return x && Date.now() - x.at < KEEP ? x.r : null;
  } catch { return null; }
}
function store(id, r) {
  const slim = { round: { id: r.round.id, name: r.round.name, finished: true }, games: (r.games || []).map(g => ({
    id: g.id, status: g.status, players: (g.players || []).map(p => ({ name: p.name, title: p.title, rating: p.rating, fideId: p.fideId, fed: p.fed })),
  })) };
  try { localStorage.setItem('ep-rd-' + id, JSON.stringify({ at: Date.now(), r: slim })); } catch { /* full storage just means no cache */ }
}
function prune() {
  try {
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith('ep-rd-')) continue;
      const x = JSON.parse(localStorage.getItem(k) || 'null');
      if (!x || Date.now() - x.at > KEEP) localStorage.removeItem(k);
    }
  } catch { /* nothing to tidy */ }
}

async function round(r) {
  if (r.finished) {
    const hit = cached(r.id);
    if (hit) return hit;
  }
  const full = await call(`${API}/broadcast/-/-/${r.id}`);
  if (full.round.finished) store(r.id, full);
  return full;
}

async function loadEvent(b) {
  const id = b.tour.id;
  const old = events.get(id);
  const tc = b.tour.info?.fideTC || 'standard';
  const full = await call(`${API}/broadcast/${id}`);
  const now = Date.now();
  const list = full.rounds.filter(r => r.finished || r.ongoing || (r.startsAt && r.startsAt < now));
  const had = new Map((old?.rounds || []).map(r => [r.round.id, r]));
  const rounds = [];
  for (const r of list) {
    const kept = had.get(r.id);
    if (kept?.round.finished) { rounds.push(kept); continue; }
    try { rounds.push(await round(r)); } catch { if (kept) rounds.push(kept); }
  }
  const ev = { tour: full.tour, tc, rounds, ongoing: list.some(r => r.ongoing) };
  // Lichess's totals only move when a game ends
  const done = rounds.reduce((s, r) => s + (r.games || []).filter(g => g.status && g.status !== '*').length, 0);
  ev.done = done;
  ev.totals = old && old.done === done ? old.totals : null;
  if (!ev.totals) {
    try { ev.totals = await call(`https://lichess.org/broadcast/${id}/players`); } catch { ev.totals = old?.totals || []; }
  }
  const byFide = new Map((ev.totals || []).filter(p => p.fideId).map(p => [String(p.fideId), p]));
  ev.unrated = ev.totals.length > 0 && ev.totals.every(p => !p.ratingDiffs);
  ev.players = [...playerGames(rounds, tc).values()].filter(p => p.rating).map(p => {
    const lp = byFide.get(String(p.fideId));
    return settle(p, lp?.ratingDiffs?.[tc] ?? null);
  });
  events.set(id, ev);
  return ev;
}

const fmt = x => (x > 0.05 ? '+' : x < -0.05 ? '−' : '') + Math.abs(x).toFixed(1);
const tone = x => (x > 0.05 ? 'up' : x < -0.05 ? 'down' : 'dim');

function roundCell(p, ev) {
  const c = el('td', 'num mono lr-round');
  const last = p.games[p.games.length - 1];
  if (!last) return c;
  if (last.stakes && last.live) {
    c.classList.add('lr-live');
    c.title = 'Win · draw · loss';
    const [w, d, l] = last.stakes;
    c.append(el('span', 'lr-dot'), el('span', 'up', fmt(w)), el('span', tone(d), fmt(d)), el('span', 'down', fmt(l)));
    return c;
  }
  if (last.change === null) { c.textContent = '–'; c.classList.add('dim'); return c; }
  c.classList.add(tone(last.change));
  c.textContent = fmt(last.change);
  c.title = ev.rounds[last.round]?.round.name || '';
  return c;
}

function rows() {
  const out = [];
  for (const ev of events.values()) {
    if (ev.unrated) continue;
    for (const p of ev.players) {
      if (view === 'india' && p.fed !== 'IND') continue;
      if (!p.games.length) continue;
      out.push({ p, ev });
    }
  }
  return out.sort((a, b) => b.p.total - a.p.total || b.p.rating - a.p.rating);
}

function rounds(p, ev) {
  const strip = el('div', 'lr-strip');
  for (const g of p.games) {
    const chip = el('span', 'lr-r mono ' + (g.change === null ? 'dim' : tone(g.change)));
    chip.append(el('span', 'lr-rn', (ev.rounds[g.round]?.round.name || '').replace(/^Round\s*/i, 'R').replace(/^Game\s*/i, 'G')),
      document.createTextNode(g.change === null ? (g.live ? 'live' : '–') : fmt(g.change)));
    chip.title = `${nice(g.opp)}${g.oppRating ? ' ' + g.oppRating : ''}`;
    strip.append(chip);
  }
  return strip;
}

function render() {
  const list = rows();
  body.replaceChildren();
  const live = [...events.values()].filter(e => !e.unrated);
  const head = [['Player'], ['Event'], ['Rating', true], ['Round', true], ['±', true], ['Live', true]];
  const trs = [];
  for (const { p, ev } of list) {
    const tr = el('tr', 'lr-row');
    const who = el('td', 'who');
    who.append(el('span', 'ttl', p.title || ''));
    if (p.fideId) {
      const a = el('a', 'dlink', nice(p.name));
      a.href = `/players?id=${p.fideId}`;
      who.append(a);
    } else who.append(document.createTextNode(nice(p.name)));
    if (p.fed) who.append(el('span', 'ev-fed mono', p.fed));
    const evCell = el('td', 'lr-ev');
    const a = el('a', 'dlink', ev.tour.name.split(' | ')[0]);
    a.href = `/events?id=${ev.tour.id}`;
    evCell.append(a);
    if (ev.tc !== 'standard') evCell.append(el('span', 'ev-fed mono', ev.tc === 'rapid' ? 'R' : 'B'));
    tr.append(who, evCell, td('num mono dim', p.rating), roundCell(p, ev),
      td('num mono ' + tone(p.total), p.played ? fmt(p.total) : '–'),
      td('num mono pts', Math.round(p.rating + p.total)));
    tr.tabIndex = 0;
    const key = ev.tour.id + ':' + p.key;
    const open = () => {
      const next = tr.nextElementSibling;
      if (next?.classList.contains('lr-more')) { next.remove(); tr.classList.remove('on'); opened.delete(key); return; }
      opened.add(key);
      const more = el('tr', 'lr-more');
      const cell = el('td');
      cell.colSpan = head.length;
      cell.append(rounds(p, ev));
      more.append(cell);
      tr.after(more);
      tr.classList.add('on');
    };
    tr.addEventListener('click', e => { if (!e.target.closest('a')) open(); });
    tr.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.target.closest('a')) open(); });
    trs.push(tr);
    if (opened.has(key)) queueMicrotask(open);
  }
  const people = list.length;
  const stats = el('p', 'label lr-stats');
  stats.textContent = `${live.length} event${live.length === 1 ? '' : 's'} · ${people} player${people === 1 ? '' : 's'}`;
  body.append(stats);
  if (!people) {
    body.append(el('p', 'label', view === 'india' ? 'No Indian players in the events on now' : 'Nothing on right now'));
    return;
  }
  const tbl = table(head, trs.slice(0, SHORT), 'rank lr-table');
  tbl.classList.add('spoil');
  body.append(tbl);
  if (trs.length > SHORT) {
    const more = el('button', 'btn ev-more', `Show all ${trs.length}`);
    more.type = 'button';
    more.addEventListener('click', () => { tbl.querySelector('tbody').append(...trs.slice(SHORT)); more.remove(); });
    body.append(more);
  }
}

async function start() {
  prune();
  chips(bar, VIEWS, view, v => { view = v; setParam('view', v === 'all' ? null : v); render(); }, 'Players');
  const top = await call(`${API}/broadcast/top`);
  const follow = (top.active || []).filter(FOLLOW).filter(started);
  if (!follow.length) { note.textContent = 'Nothing on right now'; return; }
  // Indian events first, so the India view fills in early
  follow.sort((a, b) => india(b) - india(a));
  let n = 0;
  for (const b of follow) {
    note.textContent = `Loading ${++n} of ${follow.length}…`;
    try { await loadEvent(b); render(); } catch { /* skip an event Lichess won't give us */ }
  }
  note.textContent = '';
  render();
  poll(follow);
}

async function poll(follow) {
  for (;;) {
    await sleep(POLL);
    if (document.hidden) continue;
    const live = follow.filter(b => events.get(b.tour.id)?.ongoing);
    if (!live.length) return;
    for (const b of live) {
      try { await loadEvent(b); } catch { /* try again next time */ }
    }
    render();
  }
}

start().catch(() => { note.textContent = "Couldn't reach Lichess, try again soon"; });
