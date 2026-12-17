// the players page: find anyone strong, then one player's ratings, form, games and openings
import { el } from '/assets/board.js';
import { pager } from '/assets/layout.js';
import {
  TC, display, eventShort, fmtDate, form, gameHref, gamesOf, loadGames, loadPlayers, moves, nameCell, playerHref,
  playerSearch, pts, table, td,
} from '/assets/data.js';
import { bars, card as sideCard, columns, count, side, stack, stats, thousands } from '/assets/frame.js';

const page = document.getElementById('players');
const note = page.querySelector('.data-note');
const out = page.querySelector('.data-out');
const findHost = page.querySelector('.data-bar');
const RECENT_DAYS = 14;
const SPREAD = [['<2300', 0, 2300], ['2300', 2300, 2400], ['2400', 2400, 2500], ['2500', 2500, 2600], ['2600', 2600, 2700], ['2700+', 2700, 9999]];

const year = new Date().getUTCFullYear();
const resultText = s => s === 1 ? 'Won' : s === 0 ? 'Lost' : 'Drew';
const resultCls = s => s === 1 ? 'res-w' : s === 0 ? 'res-l' : 'res-d';

// opening families, "Sicilian Defense: Najdorf" -> "Sicilian Defense"
function openings(mine, white) {
  const by = new Map();
  for (const x of mine) {
    if (x.white !== white || !x.g.op) continue;
    const fam = x.g.op.split(':')[0];
    const o = by.get(fam) || { fam, games: 0, points: 0 };
    o.games++;
    o.points += x.score;
    by.set(fam, o);
  }
  return [...by.values()].sort((a, b) => b.games - a.games || b.points - a.points).slice(0, 6);
}

function card(p, f) {
  const a = el('a', 'pl-card');
  a.href = playerHref(p.id);
  const top = el('div', 'pl-card-top');
  if (p.title) top.append(el('span', 'ttl', p.title));
  top.append(el('span', 'pl-card-fed mono', p.fed || ''));
  a.append(top, el('span', 'pl-card-name', p.name));
  const line = el('span', 'pl-card-line mono');
  line.append(el('span', 'pts', p.standard || p.rating || '–'));
  if (f) line.append(el('span', 'dim', ` · ${pts(f.points)}/${f.games}`));
  a.append(line);
  return a;
}

function landing(people, games) {
  const cutoff = new Date(Date.now() - RECENT_DAYS * 86400000).toISOString().slice(0, 10);
  const recent = new Map();
  for (const g of games) {
    if ((g.d || '') < cutoff) continue;
    for (const id of [g.wi, g.bi]) if (id) recent.set(id, (recent.get(id) || 0) + 1);
  }
  const active = [...recent.keys()].map(id => people.byId.get(id)).filter(Boolean)
    .sort((a, b) => (b.standard || 0) - (a.standard || 0));
  out.replaceChildren();
  const list = people.list;
  const feds = count(list, p => p.fed);
  const titles = count(list, p => p.title);
  const n = t => titles.find(x => x[0] === t)?.[1] || 0;
  stats([
    { k: 'Players', v: thousands(list.length), s: `FIDE list, ${people.period}` },
    { k: 'Grandmasters', v: thousands(n('GM')), s: `${thousands(n('IM'))} IMs` },
    { k: 'Nations', v: feds.length, s: `${feds[0]?.[1] || 0} from the biggest` },
    { k: 'Playing now', v: thousands(active.length), s: `Last ${RECENT_DAYS} days` },
  ]);
  side(
    sideCard('Nations', bars(feds.slice(0, 8).map(([f, c]) => [f, c, thousands(c)])), `${feds.length} in all`),
    sideCard('Titles', bars(titles.slice(0, 6).map(([t, c]) => [t, c, thousands(c)]))),
    sideCard('Rating spread', columns(SPREAD.map(([k, a, b]) => [k, list.filter(p => p.standard >= a && p.standard < b).length])), 'Standard rating'),
  );
  if (active.length) {
    const head = el('div', 'block-head');
    head.append(el('h2', null, 'Playing in the top events'));
    const grid = el('div', 'pl-grid');
    grid.append(...active.map(p => card(p, form(gamesOf(games, p.id)))));
    out.append(head, grid, pager(grid, { rows: 9, fill: true }));
  }
  note.textContent = '';
}

function profile(p, people, games) {
  const mine = gamesOf(games, p.id);
  const name = p.name || display(mine[0]?.me);
  document.title = `${name} · EnPassant`;
  document.querySelector('.page-title').textContent = name;
  const bits = [p.title, p.fed, p.born ? `born ${p.born} (${year - p.born})` : null].filter(Boolean);
  document.querySelector('.lede').textContent = bits.join(' · ');
  out.replaceChildren();

  const f = form(mine);
  stats([
    ...Object.entries(TC).map(([tc, label]) => ({ k: label, v: p[tc], s: p.rank?.[tc] ? `World #${p.rank[tc]}` : '' })),
    { k: 'In our games', v: mine.length ? `${pts(f.points)}/${f.games}` : '–', s: mine.length ? `+${f.w} =${f.d} −${f.l}${f.perf ? ` · perf ${f.perf}` : ''}` : '' },
  ]);
  const colour = w => { const g = mine.filter(x => x.white === w); return g.length ? Math.round(100 * g.reduce((t, x) => t + x.score, 0) / g.length) : 0; };
  side(mine.length ? sideCard('Results', stack([['Won', f.w, 's-a'], ['Drew', f.d, 's-b'], ['Lost', f.l, 's-c']]), `${f.games} games`) : null,
    mine.length ? sideCard('Score by colour', bars([['White', colour(true), colour(true) + '%'], ['Black', colour(false), colour(false) + '%']], { max: 100 })) : null);

  const links = el('div', 'cta pl-links');
  const cmp = el('a', 'btn', 'Compare');
  cmp.href = `/compare?a=${p.id}`;
  const fide = el('a', 'btn btn-quiet', 'FIDE profile');
  fide.href = `https://ratings.fide.com/profile/${p.id}`;
  fide.target = '_blank';
  fide.rel = 'noopener';
  links.append(cmp, fide);
  out.append(links);

  if (!mine.length) {
    out.append(el('p', 'label pl-empty', 'No games yet'));
    return;
  }

  // openings
  const ops = el('div', 'pl-ops');
  for (const [white, label] of [[true, 'As White'], [false, 'As Black']]) {
    const list = openings(mine, white);
    const box = el('div', 'panel pl-op');
    box.append(el('h3', 'panel-title', label));
    if (!list.length) box.append(el('p', 'label', 'No games yet'));
    for (const o of list) {
      const row = el('div', 'pl-op-row');
      row.append(el('span', 'pl-op-name', o.fam), el('span', 'mono dim', `${o.games} ${o.games === 1 ? 'game' : 'games'} · ${Math.round(100 * o.points / o.games)}%`));
      box.append(row);
    }
    ops.append(box);
  }
  const h1 = el('div', 'block-head');
  h1.append(el('h2', null, 'Openings'));
  out.append(h1, ops);

  // games
  const trs = mine.map(x => {
    const tr = el('tr');
    tr.append(td('mono dim', fmtDate(x.g.d)));
    const r = el('td', 'mono spoil ' + resultCls(x.score), resultText(x.score));
    tr.append(r);
    tr.append(td('dim', x.white ? 'White' : 'Black'));
    const opp = nameCell(x.theirTitle, display(x.them), x.themId ? playerHref(x.themId) : null);
    if (x.theirs) opp.append(el('span', 'dim mono up-r', ` ${x.theirs}`));
    tr.append(opp);
    tr.append(td('dim up-ev', eventShort(x.g.ev.name)));
    tr.append(td('num mono dim', moves(x.g)));
    const c = el('td', 'num');
    const a = el('a', 'text-link', 'Game');
    a.href = gameHref(x.g);
    c.append(a);
    tr.append(c);
    return tr;
  });
  const h2 = el('div', 'block-head');
  h2.append(el('h2', null, 'Games'));
  const tbl = table([['Date'], ['Result'], ['Colour'], ['Opponent'], ['Event'], ['Moves', true], ['', true]], trs, 'rank pl-games');
  out.append(h2, tbl, pager(tbl, { per: 10 }));
  note.textContent = '';
}

Promise.all([loadPlayers(), loadGames().catch(() => ({ games: [] }))]).then(([people, { games }]) => {
  playerSearch(findHost, people, p => { location.href = playerHref(p.id); });
  const id = Number(new URLSearchParams(location.search).get('id'));
  if (!id) return landing(people, games);
  let p = people.byId.get(id);
  if (!p) {
    // not in the list, build what we can from their games
    const any = games.find(g => g.wi === id || g.bi === id);
    if (!any) { note.textContent = 'Player not found'; return; }
    const white = any.wi === id;
    p = { id, name: display(white ? any.w : any.b), title: white ? any.wt : any.bt, standard: white ? any.we : any.be };
  }
  profile(p, people, games);
}).catch(() => { note.textContent = "Couldn't load, try again soon"; });
