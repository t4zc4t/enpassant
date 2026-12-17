// two players side by side, and their games against each other
import { el } from '/assets/board.js';
import { pager } from '/assets/layout.js';
import {
  TC, display, eventShort, fmtDate, form, gameHref, gamesOf, loadGames, loadPlayers, moves, playerHref,
  playerSearch, pts, setParam, table, td,
} from '/assets/data.js';
import { card, side, stack, stats } from '/assets/frame.js';

const page = document.getElementById('compare');
const note = page.querySelector('.data-note');
const out = page.querySelector('.data-out');
const pickers = page.querySelector('.data-bar');
const year = new Date().getUTCFullYear();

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
    ['World rank, standard', a.rank?.standard ? '#' + a.rank.standard : '–', b.rank?.standard ? '#' + b.rank.standard : '–'],
    ['Score in our games', fa.games ? `${pts(fa.points)}/${fa.games}` : '–', fb.games ? `${pts(fb.points)}/${fb.games}` : '–'],
    ['Performance', fa.perf || '–', fb.perf || '–', true],
    ['Classical games decided', decisive(ga), decisive(gb)],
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
    { k: 'Games', v: fa.games + fb.games, s: 'Between them, in our list' },
  ]);
  const res = f => f.games ? stack([['Won', f.w, 's-a'], ['Drew', f.d, 's-b'], ['Lost', f.l, 's-c']]) : el('p', 'label', 'No games yet');
  side(card("Player one's results", res(fa), fa.games ? `${fa.games} games` : ''), card("Player two's results", res(fb), fb.games ? `${fb.games} games` : ''));
  const head = el('div', 'block-head');
  head.append(el('h2', null, 'Head to head'));
  out.append(head);
  if (!h2h.length) {
    out.append(el('p', 'label', 'Not met yet'));
  } else {
    const f = form(h2h);
    out.append(el('p', 'cmp-score mono spoil', `${a.name.split(' ').pop()} ${pts(f.points)} – ${pts(f.games - f.points)} ${b.name.split(' ').pop()}`));
    const tbl = table([['Date'], ['White'], ['Result'], ['Black'], ['Opening'], ['Event'], ['Moves', true], ['', true]], h2h.map(x => {
      const tr = el('tr');
      tr.append(td('mono dim', fmtDate(x.g.d)), td(null, display(x.g.w)), td('mono pts spoil', x.g.res.replace('1/2-1/2', '½-½')), td(null, display(x.g.b)),
        td('dim', x.g.op || '–'), td('dim up-ev', eventShort(x.g.ev.name)), td('num mono dim', moves(x.g)));
      const c = el('td', 'num');
      const l = el('a', 'text-link', 'Game');
      l.href = gameHref(x.g);
      c.append(l);
      tr.append(c);
      return tr;
    }), 'rank');
    out.append(tbl, pager(tbl, { per: 10 }));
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
  let a = people.byId.get(Number(q.get('a'))) || top[0];
  let b = people.byId.get(Number(q.get('b'))) || (a === top[0] ? top[1] : top[0]);
  render(a, b, people, games);
}).catch(() => { note.textContent = "Couldn't load, try again soon"; });
