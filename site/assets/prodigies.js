// the best young players on FIDE's list: by age, by age group, who climbed, youngest titled
import { el } from '/assets/board.js';
import { TC, chips, loadPlayers, nameCell, playerHref, setParam, table, td } from '/assets/data.js';
import { fillRows, pager, tabs } from '/assets/layout.js';
import { bars, card, columns, count, side, stats } from '/assets/frame.js';

const page = document.getElementById('prodigies');
const note = page.querySelector('.data-note');
const bar = page.querySelector('.data-bar');
const out = page.querySelector('.data-out');
const GROUPS = [8, 10, 12, 14, 16, 18, 20];
const SHOW = 100;
const CLIMB = 24;
const YOUNGEST = 5;
const TCS = Object.keys(TC);
const LISTS = [['open', 'Everyone'], ['girls', 'Girls'], ['india', 'India']];

const q = new URLSearchParams(location.search);
const state = {
  tc: TC[q.get('tc')] ? q.get('tc') : 'standard',
  list: LISTS.some(([v]) => v === q.get('list')) ? q.get('list') : 'open',
  under: GROUPS.includes(+q.get('under')) ? +q.get('under') : 16,
};

let data, known;

const fits = p => state.list === 'open' || (state.list === 'girls' ? p.girl : p.fed === 'IND');
const age = p => data.year - p.born;
const gain = p => {
  const was = p.was?.[TCS.indexOf(state.tc)];
  return was && p[state.tc] ? p[state.tc] - was : null;
};
const href = p => known.has(p.id) ? playerHref(p.id) : `https://ratings.fide.com/profile/${p.id}`;
const byRating = (a, b) => b[state.tc] - a[state.tc] || a.name.localeCompare(b.name);

function link(p, cls, text) {
  const a = el('a', cls, text ?? p.name);
  a.href = href(p);
  if (!known.has(p.id)) { a.target = '_blank'; a.rel = 'noopener'; }
  return a;
}

function nameTd(p) {
  const c = nameCell(p.title, p.name, null);
  c.lastChild.replaceWith(link(p, 'dlink'));
  return c;
}

function gainTd(p) {
  const d = gain(p);
  if (d === null) return td('num mono dim', '–');
  return td('num mono ' + (d > 0 ? 'up' : d < 0 ? 'down' : 'dim'), d > 0 ? '+' + d : String(d));
}

// one tile per age: the top player born that year
function ladder(pool) {
  const grid = el('div', 'pd-ladder');
  for (let a = 6; a <= GROUPS[GROUPS.length - 1]; a++) {
    const [best, ...rest] = pool.filter(p => age(p) === a).sort(byRating);
    if (!best) continue;
    const t = link(best, 'pl-card pd-age', '');
    const top = el('div', 'pl-card-top');
    top.append(el('span', 'pd-age-n', `Age ${a}`), el('span', 'pl-card-fed mono', best.fed || ''));
    const name = el('span', 'pl-card-name');
    if (best.title) name.append(el('span', 'ttl', best.title));
    name.append(document.createTextNode(best.name));
    const line = el('span', 'pl-card-line mono');
    line.append(el('span', 'pts', best[state.tc]));
    const d = gain(best);
    if (d) line.append(el('span', d > 0 ? 'pd-up' : 'pd-down', ` ${d > 0 ? '+' : ''}${d}`));
    // the next three born that year, so each age reads as a small race
    const next = el('span', 'pd-next');
    for (let i = 0; i < 3; i++) {
      const p = rest[i];
      const r = el('span', p ? '' : 'none');
      r.append(el('b', null, p ? p.name : '–'), el('span', 'mono', p ? p[state.tc] : ''));
      next.append(r);
    }
    t.append(top, name, line, next);
    grid.append(t);
  }
  return grid;
}

function groupTable(pool) {
  const rows = pool.filter(p => age(p) <= state.under).sort(byRating).slice(0, SHOW);
  if (!rows.length) return el('p', 'label', 'No one in this group yet');
  const month = rows.some(p => gain(p) !== null);
  const trs = rows.map((p, i) => {
    const tr = el('tr');
    tr.append(td('pos mono', i + 1), nameTd(p), td('fed mono', p.fed), td('num mono dim', p.born), td('num mono dim', age(p)), td('num mono pts', p[state.tc]));
    if (month) tr.append(gainTd(p));
    return tr;
  });
  const cols = [['#'], ['Player'], ['Fed'], ['Born', true], ['Age', true], ['Rating', true]];
  if (month) cols.push(['Month', true]);
  return table(cols, trs, 'rank pd-table');
}

function climbers(pool) {
  const rows = pool.filter(p => gain(p) > 0).sort((a, b) => gain(b) - gain(a) || byRating(a, b)).slice(0, CLIMB);
  if (!rows.length) return null;
  const trs = rows.map((p, i) => {
    const tr = el('tr');
    tr.append(td('pos mono', i + 1), nameTd(p), td('fed mono', p.fed), td('num mono dim', age(p)), td('num mono pts', p[state.tc]), gainTd(p));
    return tr;
  });
  const t = table([['#'], ['Player'], ['Fed'], ['Age', true], ['Rating', true], ['Gain', true]], trs, 'rank pd-table');
  const box = el('div', 'pd-climb');
  box.append(t, pager(t, { per: 8 }));
  return box;
}

function youngest(pool) {
  const grid = el('div', 'pl-ops pd-titles');
  for (const t of ['GM', 'IM', 'WGM', 'WIM']) {
    const list = pool.filter(p => p.title === t || p.wtitle === t)
      .sort((a, b) => b.born - a.born || (b.standard || 0) - (a.standard || 0)).slice(0, YOUNGEST);
    if (!list.length) continue;
    const box = el('div', 'panel pl-op');
    box.append(el('h3', 'panel-title', t));
    for (const p of list) {
      const row = el('div', 'pl-op-row');
      row.append(link(p, 'pl-op-name dlink'), el('span', 'mono dim', `${p.fed} · ${p.born}`));
      box.append(row);
    }
    grid.append(box);
  }
  return grid.childElementCount ? grid : null;
}

function groupPane(pool) {
  const pane = el('div', 'pd-group');
  const pick = el('div', 'chips pd-under');
  let shown = [];
  const fill = () => {
    shown.forEach(x => x.remove());
    const t = groupTable(pool);
    shown = t.classList.contains('table-box') ? [t, pager(t, { per: 8 })] : [t];
    pane.append(...shown);
  };
  chips(pick, GROUPS.map(g => [g, `U${g}`]), state.under, v => {
    state.under = v;
    setParam('under', v === 16 ? null : v);
    fill();
  }, 'Age group');
  pane.append(pick);
  fill();
  return pane;
}

function render() {
  const pool = data.players.filter(p => p[state.tc] && fits(p));
  glance(pool);
  out.replaceChildren();
  if (!pool.length) {
    out.append(el('p', 'label', 'No one here yet'));
    return;
  }
  // one card, a tab per view, so the same player never shows twice
  const parts = [['Best at every age', ladder(pool)], ['Top by age group', groupPane(pool)]];
  const up = climbers(pool);
  if (up) parts.push([`Climbed since ${data.previousPeriod}`, up]);
  // titles don't depend on the time control
  const titled = youngest(data.players.filter(fits));
  if (titled) parts.push(['Youngest titled', titled]);
  out.append(tabs(parts, { key: 'prodigies' }));
  fillRows(out.querySelector('.pd-ladder'));
  if (titled) fillRows(titled);
}

// the numbers behind the players on show
function glance(pool) {
  const best = list => list.reduce((m, p) => Math.max(m, p[state.tc] || 0), 0) || '–';
  const gms = data.players.filter(fits).filter(p => p.title === 'GM');
  const youngGm = gms.length ? Math.min(...gms.map(age)) : null;
  const feds = count(pool, p => p.fed);
  stats([
    { k: '2600 and up', v: pool.filter(p => p[state.tc] >= 2600).length, s: 'Aged 20 and under' },
    { k: 'Best under 16', v: best(pool.filter(p => age(p) <= 16)), s: `${TC[state.tc]} rating` },
    { k: 'Youngest GM', v: youngGm ?? '–', s: youngGm ? 'Years old' : '' },
    { k: 'Nations', v: feds.length, s: `${pool.length} players` },
  ]);
  side(
    card('Players by age', columns(GROUPS.map(g => [String(g), pool.filter(p => age(p) <= g && age(p) > g - 2).length])), 'Two years to a column'),
    card('Nations', bars(feds.slice(0, 6)), `${feds.length} in all`),
    card('Titles', bars(count(pool, p => p.title).slice(0, 7))),
  );
}

function controls() {
  const tcs = el('div', 'chips');
  chips(tcs, Object.entries(TC), state.tc, v => { state.tc = v; setParam('tc', v === 'standard' ? null : v); render(); }, 'Time control');
  const lists = el('div', 'chips');
  chips(lists, LISTS, state.list, v => { state.list = v; setParam('list', v === 'open' ? null : v); render(); }, 'Which players');
  bar.replaceChildren(tcs, lists);
}

Promise.all([
  fetch('/data/prodigies.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }),
  loadPlayers().catch(() => null),
]).then(([d, people]) => {
  data = d;
  known = new Set(people ? people.list.map(p => p.id) : []);
  controls();
  render();
  note.textContent = `FIDE list, ${data.period}`;
}).catch(() => { note.textContent = 'Coming with the next FIDE list'; });
