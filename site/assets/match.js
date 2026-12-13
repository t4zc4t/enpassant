// which top player's openings and habits are closest to a Lichess player's
import { el } from '/assets/board.js';
import { display, firstDay, loadGames, loadPlayers, playerHref, setParam } from '/assets/data.js';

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

function result(user, mine, ranked, since) {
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

  const cols = el('div', 'mt-cols');
  cols.append(bars(`${user} with White`, mine, 0), bars(`${best.p.name} with White`, best.p.prof, 0),
    bars(`${user} with Black`, mine, 1), bars(`${best.p.name} with Black`, best.p.prof, 1));
  out.append(cols);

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
  note.textContent = `${mine.games} of ${user}'s rated games on Lichess against ${ranked.length} grandmasters from the events we follow since ${since} · nothing is stored`;
}

let pool = null, since = '';
async function run(user) {
  user = user.trim();
  if (!NAME_OK.test(user)) { note.textContent = "That doesn't look like a Lichess username"; return; }
  setParam('user', user);
  out.replaceChildren();
  note.textContent = 'Reading your games from Lichess…';
  try {
    if (!pool) {
      const [{ games }, people] = await Promise.all([loadGames(), loadPlayers()]);
      pool = topPlayers(games, people);
      since = firstDay(games);
    }
    const games = await lichessGames(user, n => { note.textContent = `Reading your games from Lichess… ${n}`; });
    if (games.length < 10) { note.textContent = `${user} needs at least 10 rated blitz, rapid or classical games`; return; }
    const mine = profile(games);
    const ranked = pool.map(p => ({ p, score: likeness(mine, p.prof) })).filter(r => r.score != null).sort((a, b) => b.score - a.score);
    if (!ranked.length) { note.textContent = 'Not enough games to compare yet'; return; }
    result(user, mine, ranked, since);
  } catch (e) {
    note.textContent = e.message === 'missing' ? `No Lichess player called ${user}`
      : e.message === 'busy' ? 'Lichess asked us to slow down, try again in a minute'
        : "Couldn't reach Lichess right now, try again in a minute";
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
note.textContent = '';
const start = new URLSearchParams(location.search).get('user');
if (start) { input.value = start; run(start); }
