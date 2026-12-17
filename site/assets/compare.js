// two players side by side, and their games against each other
import { el } from '/assets/board.js';
import { pager, tabs } from '/assets/layout.js';
import {
  TC, display, eventShort, fmtDate, form, gameHref, gamesOf, loadGames, loadPlayers, moves, playerHref,
  playerSearch, pts, setParam, table, td,
} from '/assets/data.js';
import { bars, card, columns, side, stack, stats } from '/assets/frame.js';

const page = document.getElementById('compare');
const note = page.querySelector('.data-note');
const out = page.querySelector('.data-out');
const pickers = page.querySelector('.data-bar');
const year = new Date().getUTCFullYear();

// the event name links to the game itself
function eventTd(g) {
  const c = el('td', 'dim up-ev');
  const l = el('a', 'text-link', eventShort(g.ev.name));
  l.href = gameHref(g);
  l.title = g.ev.name;
  c.append(l);
  return c;
}

const LENGTH = [['<30', 0, 30], ['30', 30, 40], ['40', 40, 50], ['50', 50, 60], ['60', 60, 70], ['70+', 70, 1e9]];

// the default pair: two of the top 30 who have met in our games, else the top two
function startPair(top, games) {
  const rank = new Map(top.slice(0, 30).map((p, i) => [p.id, i]));
  const met = new Map();
  for (const g of games) {
    if (!rank.has(g.wi) || !rank.has(g.bi)) continue;
    const k = [g.wi, g.bi].sort((x, y) => rank.get(x) - rank.get(y)).join(' ');
    met.set(k, (met.get(k) || 0) + 1);
  }
  const best = [...met.entries()].sort((x, y) => y[1] - x[1] || x[0].split(' ').reduce((t, id) => t + rank.get(+id), 0) - y[0].split(' ').reduce((t, id) => t + rank.get(+id), 0))[0];
  return best ? best[0].split(' ').map(id => top[rank.get(+id)]) : [top[0], top[1]];
}

function header(slot, p, people, onPick) {
  const box = el('div', 'cmp-pick');
  box.append(el('span', 'label', slot === 'a' ? 'Player one' : 'Player two'));
  const name = el('a', 'cmp-name');
  name.href = playerHref(p.id);
  if (p.title) name.append(el('span', 'ttl', p.title));
  name.append(document.createTextNode(p.name));
  box.append(name);
  playerSearch(box, people, onPick, 'Swap for someone else');
  return box;
}

function render(a, b, people, games) {
  document.title = `${a.name} vs ${b.name} · EnPassant`;
  pickers.replaceChildren(
    header('a', a, people, p => go(p, b)),
    el('span', 'cmp-vs', 'vs'),
    header('b', b, people, p => go(a, p)));

  const ga = gamesOf(games, a.id), gb = gamesOf(games, b.id);
  const fa = form(ga), fb = form(gb);
  const decisive = list => {
    const c = list.filter(x => x.g.ev.tc === 'standard');
    return c.length ? Math.round(100 * c.filter(x => x.score !== 0.5).length / c.length) + '%' : '–';
  };
  const rows = [
    ['Federation', a.fed || '–', b.fed || '–'],
    ['Age', a.born ? year - a.born : '–', b.born ? year - b.born : '–'],
    ...Object.entries(TC).map(([tc, label]) => [label, a[tc] || '–', b[tc] || '–', true]),
    ['World rank', a.rank?.standard ? '#' + a.rank.standard : '–', b.rank?.standard ? '#' + b.rank.standard : '–'],
    ['Score in our games', fa.games ? `${pts(fa.points)}/${fa.games}` : '–', fb.games ? `${pts(fb.points)}/${fb.games}` : '–'],
    ['Performance', fa.perf || '–', fb.perf || '–', true],
    ['Decisive', decisive(ga), decisive(gb)],
  ];
  const trs = rows.map(([label, x, y, higher]) => {
    const tr = el('tr');
    const better = higher && typeof x === 'number' && typeof y === 'number' ? (x > y ? 'a' : y > x ? 'b' : null) : null;
    const ca = td('num mono cmp-v' + (better === 'a' ? ' cmp-best' : ''), x), cb = td('mono cmp-v' + (better === 'b' ? ' cmp-best' : ''), y);
    // a bar under each number, so the gap reads at a glance
    if (higher && typeof x === 'number' && typeof y === 'number') {
      const floor = Math.min(x, y) * 0.8, top = Math.max(x, y) - floor || 1;
      for (const [c, v] of [[ca, x], [cb, y]]) {
        const b = el('span', 'cmp-bar');
        b.style.setProperty('--w', ((v - floor) / top).toFixed(3));
        c.append(b);
      }
    }
    tr.append(ca, td('cmp-label', label), cb);
    return tr;
  });
  const box = el('div', 'table-box cmp-box');
  const t = el('table', 'cmp-table');
  const tb = el('tbody');
  tb.append(...trs);
  t.append(tb);
  box.append(t);
  out.replaceChildren(box);

  // head to head
  const h2h = ga.filter(x => x.themId === b.id);
  const hf = form(h2h);
  const gap = (a.standard && b.standard) ? Math.abs(a.standard - b.standard) : null;
  stats([
    { k: 'Rating gap', v: gap ?? '–', s: 'Standard' },
    { k: 'Head to head', v: h2h.length ? `${pts(hf.points)}–${pts(hf.games - hf.points)}` : '–', s: h2h.length ? `${h2h.length} game${h2h.length === 1 ? '' : 's'} in our list` : 'Not met yet' },
    { k: 'Age gap', v: a.born && b.born ? Math.abs(a.born - b.born) : '–', s: 'Years' },
    { k: 'Games', v: fa.games + fb.games, s: 'Both players, in our list' },
  ]);
  const res = f => f.games ? stack([['Won', f.w, 's-a'], ['Drew', f.d, 's-b'], ['Lost', f.l, 's-c']]) : el('p', 'label', 'No games yet');
  const colours = (list, f) => bars([['With White', f(list.filter(x => x.white))], ['With Black', f(list.filter(x => !x.white))]].map(([k, v]) => [k, v, v + '%']), { max: 100 });
  const pct = l => l.length ? Math.round(100 * l.reduce((t, x) => t + x.score, 0) / l.length) : 0;
  const both = el('div', 'cmp-side');
  for (const [k, list] of [['Player one', ga], ['Player two', gb]]) {
    const g = el('div', 'cmp-col');
    g.append(el('span', 'label', k), colours(list, pct));
    both.append(g);
  }
  // how long their games ran: the meetings if any, else all of both
  const pool = h2h.length ? h2h : [...ga, ...gb];
  const len = LENGTH.map(([k, lo, hi]) => [k, pool.filter(x => { const m = moves(x.g); return m >= lo && m < hi; }).length]);
  side(
    card("Player one's results", res(fa), fa.games ? `${fa.games} games` : ''),
    card("Player two's results", res(fb), fb.games ? `${fb.games} games` : ''),
    card('Score by colour', both),
    card('Moves per game', columns(len), h2h.length ? 'Games between them' : 'Both players'),
  );
  const head = el('div', 'block-head');
  if (h2h.length) {
    // games between them, told from player one's side so no name shows twice
    head.append(el('h2', null, 'Head to head'));
    const tbl = table([['Date'], ['Player one'], ['Result'], ['Opening'], ['Event'], ['Moves', true]], h2h.map(x => {
      const tr = el('tr');
      tr.append(td('mono dim nowrap', fmtDate(x.g.d)), td(null, x.white ? 'White' : 'Black'), td('mono pts spoil cmp-res', x.score === 1 ? 'Won' : x.score === 0 ? 'Lost' : 'Drew'),
        td('dim up-ev', (x.g.op || '–').split(':')[0]), eventTd(x.g), td('num mono dim', moves(x.g)));
      return tr;
    }), 'rank');
    out.append(head, tbl, pager(tbl, { per: 8 }));
  } else {
    // not met yet, so each player's own last games fill the space
    head.append(el('h2', null, 'Last games'));
    const last = list => {
      const rows = [...list].sort((x, y) => (y.g.d || '').localeCompare(x.g.d || '')).slice(0, 8);
      if (!rows.length) return el('p', 'label', 'No games yet');
      return table([['Date'], ['Against'], ['Colour'], ['Result'], ['Event']], rows.map(x => {
        const tr = el('tr');
        tr.append(td('mono dim nowrap', fmtDate(x.g.d)), td(null, display(x.them)), td('dim', x.white ? 'White' : 'Black'),
          td('mono pts spoil cmp-res', x.score === 1 ? 'Won' : x.score === 0 ? 'Lost' : 'Drew'), eventTd(x.g));
        return tr;
      }), 'rank');
    };
    out.append(head, tabs([['Player one', last(ga)], ['Player two', last(gb)]], { key: 'compare' }));
  }
  note.textContent = '';
}

let people, games;
function go(a, b) {
  setParam('a', a.id);
  setParam('b', b.id);
  render(a, b, people, games);
}

Promise.all([loadPlayers(), loadGames().catch(() => ({ games: [] }))]).then(([p, g]) => {
  people = p;
  games = g.games;
  const q = new URLSearchParams(location.search);
  const top = people.list.filter(x => x.rank?.standard).sort((x, y) => x.rank.standard - y.rank.standard);
  const [p1, p2] = startPair(top, games);
  let a = people.byId.get(Number(q.get('a'))) || p1;
  let b = people.byId.get(Number(q.get('b'))) || (a === p1 ? p2 : p1);
  render(a, b, people, games);
}).catch(() => { note.textContent = "Couldn't load, try again soon"; });
