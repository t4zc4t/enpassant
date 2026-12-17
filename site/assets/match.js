// which top player's openings and habits are closest to a Lichess player's
import { el } from '/assets/board.js';
import { display, loadGames, loadPlayers, playerHref, setParam, table, td } from '/assets/data.js';
import { fillRows, pager, tabs } from '/assets/layout.js';
import { bars as hbars, card, columns, count, side, stats } from '/assets/frame.js';

const page = document.getElementById('match');
const note = page.querySelector('.data-note');
const bar = page.querySelector('.data-bar');
const out = page.querySelector('.data-out');
const MAX_GAMES = 200;
const MIN_GM_GAMES = 12;
const NAME_OK = /^[A-Za-z0-9_-]{2,30}$/;

// opening families by ECO range
const GROUPS = [
  ['A00', 'A09', 'Réti and flank openings'],
  ['A10', 'A39', 'English'],
  ['A40', 'A79', '1.d4 sidelines and Benoni'],
  ['A80', 'A99', 'Dutch'],
  ['B00', 'B19', 'Caro-Kann and 1.e4 sidelines'],
  ['B20', 'B99', 'Sicilian'],
  ['C00', 'C19', 'French'],
  ['C20', 'C99', '1.e4 e5'],
  ['D00', 'D05', "Queen's pawn and London"],
  ['D06', 'D69', "Queen's Gambit"],
  ['D70', 'D99', 'Grünfeld'],
  ['E00', 'E59', 'Catalan and Nimzo-Indian'],
  ['E60', 'E99', "King's Indian"],
];
const groupOf = eco => {
  if (!/^[A-E]\d\d$/.test(eco || '')) return -1;
  return GROUPS.findIndex(([a, b]) => eco >= a && eco <= b);
};

// shares of each opening group per colour, plus three habits
function profile(games) {
  const counts = [new Array(GROUPS.length).fill(0), new Array(GROUPS.length).fill(0)];
  const n = [0, 0];
  let decisive = 0, moves = 0, quick = 0;
  for (const g of games) {
    const k = groupOf(g.eco);
    if (k >= 0) { counts[g.white ? 0 : 1][k]++; n[g.white ? 0 : 1]++; }
    if (!g.draw) decisive++;
    moves += g.moves;
    if (g.moves < 25) quick++;
  }
  const total = games.length || 1;
  return {
    games: games.length,
    n,
    shares: counts.map((c, i) => c.map(x => (n[i] ? x / n[i] : 0))),
    decisive: decisive / total,
    length: moves / total,
    quick: quick / total,
  };
}

function likeness(a, b) {
  // openings: how much of the two repertoires overlap, per colour
  const parts = [];
  for (const c of [0, 1]) {
    if (a.n[c] < 3 || b.n[c] < 3) continue;
    let overlap = 0;
    for (let k = 0; k < GROUPS.length; k++) overlap += Math.min(a.shares[c][k], b.shares[c][k]);
    parts.push(overlap);
  }
  if (!parts.length) return null;
  const openings = parts.reduce((s, x) => s + x, 0) / parts.length;
  const habits = 1 - (Math.abs(a.decisive - b.decisive) + Math.min(1, Math.abs(a.length - b.length) / 40) + Math.abs(a.quick - b.quick)) / 3;
  return 0.8 * openings + 0.2 * habits;
}

function topPlayers(games, people) {
  const by = new Map();
  for (const g of games) {
    if (g.p < 2) continue;
    for (const white of [true, false]) {
      const id = white ? g.wi : g.bi;
      if (!id) continue;
      const rating = white ? g.we : g.be;
      if (!by.has(id)) by.set(id, { id, name: display(white ? g.w : g.b), title: white ? g.wt : g.bt, rating: 0, list: [] });
      const p = by.get(id);
      p.rating = Math.max(p.rating, rating || 0);
      p.list.push({ white, eco: g.eco, draw: g.res === '1/2-1/2', moves: Math.ceil(g.p / 2) });
    }
  }
  const pool = [];
  for (const p of by.values()) {
    const card = people.byId.get(p.id);
    const title = card?.title || p.title;
    if (title !== 'GM' || p.list.length < MIN_GM_GAMES) continue;
    pool.push({ ...p, name: card?.name || p.name, rating: card?.standard || p.rating, prof: profile(p.list) });
  }
  return pool;
}

async function lichessGames(user, onCount) {
  const url = `https://lichess.org/api/games/user/${encodeURIComponent(user)}?max=${MAX_GAMES}&rated=true&perfType=blitz,rapid,classical&opening=true&moves=true`;
  const res = await fetch(url, { headers: { Accept: 'application/x-ndjson' } });
  if (res.status === 404) throw new Error('missing');
  if (res.status === 429) throw new Error('busy');
  if (!res.ok) throw new Error('down');
  const me = user.toLowerCase();
  const games = [];
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      const g = JSON.parse(line);
      if (g.variant !== 'standard' || !g.opening) continue;
      const white = g.players?.white?.user?.id === me;
      const plies = g.moves ? g.moves.split(' ').length : 0;
      if (plies < 2) continue;
      games.push({ white, eco: g.opening.eco, draw: !g.winner, moves: Math.ceil(plies / 2) });
      onCount(games.length);
    }
  }
  return games;
}

function favourites(prof, c, howMany = 3) {
  return prof.shares[c].map((s, k) => [s, k]).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]).slice(0, howMany);
}

function bars(title, prof, c) {
  const box = el('div', 'panel mt-rep');
  box.append(el('h3', 'panel-title', title));
  const fav = favourites(prof, c, 5);
  if (!fav.length) box.append(el('p', 'label', 'Not enough games'));
  for (const [s, k] of fav) {
    const row = el('div', 'mt-row');
    const b = el('span', 'mt-bar');
    b.style.setProperty('--w', Math.round(s * 100) + '%');
    row.append(el('span', 'mt-name', GROUPS[k][2]), el('span', 'mono dim', Math.round(s * 100) + '%'), b);
    box.append(row);
  }
  return box;
}

function result(user, mine, ranked) {
  const [best, ...rest] = ranked;
  out.replaceChildren();
  const hero = el('div', 'mt-hero');
  hero.append(el('span', 'label', `${user} plays most like`));
  const name = el('a', 'mt-gm');
  name.href = playerHref(best.p.id);
  name.append(el('span', 'ttl', 'GM'), document.createTextNode(best.p.name));
  hero.append(name, el('span', 'mt-score mono', `${Math.round(best.score * 100)}% alike`));
  const why = [];
  for (const [c, side] of [[0, 'White'], [1, 'Black']]) {
    const a = favourites(mine, c, 1)[0], b = favourites(best.p.prof, c, 1)[0];
    if (a && b && a[1] === b[1]) why.push(`Both end up in the ${GROUPS[a[1]][2]} most with ${side}`);
  }
  if (Math.abs(mine.decisive - best.p.prof.decisive) < 0.1) why.push(`Similar share of decisive games, about ${Math.round(mine.decisive * 100)}%`);
  if (why.length) {
    const ul = el('ul', 'mt-why');
    ul.append(...why.map(t => el('li', null, t)));
    hero.append(ul);
  }
  out.append(hero);

  // one card, a tab per colour, so each name shows once
  const side = c => {
    const cols = el('div', 'mt-cols');
    cols.append(bars('You', mine, c), bars('GM', best.p.prof, c));
    return cols;
  };
  out.append(tabs([['With White', side(0)], ['With Black', side(1)]], { key: 'match' }));

  const head = el('div', 'block-head');
  head.append(el('h2', null, 'Also close'));
  const list = el('div', 'mt-list');
  for (const r of rest.slice(0, 6)) {
    const a = el('a', 'mt-item');
    a.href = playerHref(r.p.id);
    a.append(el('span', 'ttl', 'GM'), el('span', 'mt-item-name', r.p.name), el('span', 'mono dim', r.p.rating || ''), el('span', 'mono pts', `${Math.round(r.score * 100)}%`));
    list.append(a);
  }
  out.append(head, list);
  fillRows(list);
  note.textContent = `${mine.games} games · ${ranked.length} GMs`;
}

// before a search, the GMs we match against, so the page is never empty
function poolView() {
  const fav = (p, c) => { const f = favourites(p.prof, c, 1)[0]; return f ? GROUPS[f[1]][2] : '–'; };
  const rows = [...pool].sort((a, b) => b.rating - a.rating).map(p => {
    const tr = el('tr');
    const who = el('td', 'who');
    const a = el('a', 'dlink', p.name);
    a.href = playerHref(p.id);
    who.append(el('span', 'ttl', 'GM'), a);
    tr.append(who, td('num mono pts', p.rating || '–'), td('dim', fav(p, 0)), td('dim', fav(p, 1)), td('num mono dim', p.list.length));
    return tr;
  });
  const head = el('div', 'block-head');
  head.append(el('h2', null, 'The GM pool'));
  const tbl = table([['GM'], ['Rating', true], ['With White'], ['With Black'], ['Games', true]], rows, 'mt-pool');
  out.replaceChildren(head, tbl, pager(tbl, { per: 22 }));
  note.textContent = '';
  glance();
}

// the numbers behind the pool
function glance() {
  const games = pool.reduce((t, p) => t + p.list.length, 0);
  const decisive = pool.reduce((t, p) => t + p.prof.decisive, 0) / (pool.length || 1);
  const length = pool.reduce((t, p) => t + p.prof.length, 0) / (pool.length || 1);
  stats([
    { k: 'GMs in the pool', v: pool.length, s: `${MIN_GM_GAMES}+ games each` },
    { k: 'Their games', v: games.toLocaleString('en-GB'), s: 'Read for openings' },
    { k: 'Decisive', v: Math.round(100 * decisive) + '%', s: 'Average share' },
    { k: 'Game length', v: Math.round(length), s: 'Moves, on average' },
  ]);
  const top = c => count(pool, p => { const f = favourites(p.prof, c, 1)[0]; return f ? GROUPS[f[1]][2] : null; }).slice(0, 6);
  const bands = [['<2500', 0, 2500], ['2500', 2500, 2550], ['2550', 2550, 2600], ['2600', 2600, 2650], ['2650', 2650, 2700], ['2700+', 2700, 9999]];
  side(
    card('Top choice with White', hbars(top(0)), 'GMs who play it most'),
    card('Top choice with Black', hbars(top(1)), 'GMs who play it most'),
    card('Ratings in the pool', columns(bands.map(([k, lo, hi]) => [k, pool.filter(p => p.rating >= lo && p.rating < hi).length])), 'Fifty points to a column'),
  );
}

let pool = null;
const loadPool = async () => {
  if (!pool) {
    const [{ games }, people] = await Promise.all([loadGames(), loadPlayers()]);
    pool = topPlayers(games, people);
  }
  return pool;
};

async function run(user) {
  user = user.trim();
  if (!NAME_OK.test(user)) { note.textContent = 'Not a Lichess username'; return; }
  setParam('user', user);
  note.textContent = 'Loading…';
  try {
    await loadPool();
    const games = await lichessGames(user, n => { note.textContent = `Loading… ${n}`; });
    if (games.length < 10) { note.textContent = 'Needs 10+ rated games'; return; }
    const mine = profile(games);
    const ranked = pool.map(p => ({ p, score: likeness(mine, p.prof) })).filter(r => r.score != null).sort((a, b) => b.score - a.score);
    if (!ranked.length) { note.textContent = 'Not enough games yet'; return; }
    result(user, mine, ranked);
  } catch (e) {
    if (pool && !out.querySelector('.mt-hero')) poolView();
    note.textContent = e.message === 'missing' ? `No Lichess player called ${user}`
      : e.message === 'busy' ? 'Lichess is busy, try again soon'
        : "Couldn't reach Lichess, try again soon";
  }
}

const form = el('form', 'mt-form');
const input = el('input', 'find-input');
input.type = 'search';
input.placeholder = 'Your Lichess username';
input.setAttribute('aria-label', 'Your Lichess username');
input.autocomplete = 'off';
input.spellcheck = false;
const go = el('button', 'btn btn-solid', 'Find my match');
go.type = 'submit';
form.append(input, go);
form.addEventListener('submit', e => { e.preventDefault(); run(input.value); });
bar.append(form);
const start = new URLSearchParams(location.search).get('user');
if (start) { input.value = start; run(start); }
else loadPool().then(poolView).catch(() => { note.textContent = "Couldn't load, try again soon"; });
