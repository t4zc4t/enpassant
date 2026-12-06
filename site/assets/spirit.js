// who plays for a result in classical chess, from the games we've saved
import { el } from '/assets/board.js';
import { chips, display, firstDay, loadGames, nameCell, playerHref, setParam, table, td } from '/assets/data.js';

const page = document.getElementById('spirit');
const note = page.querySelector('.data-note');
const bar = page.querySelector('.data-bar');
const out = page.querySelector('.data-out');
const MIN_GAMES = 5;
const FULL_DRAW = 60;   // a draw this long (in moves) counts as fully fought

const q = new URLSearchParams(location.search);
const state = { floor: q.get('floor') || '2600' };

function tally(games) {
  const by = new Map();
  for (const g of games) {
    if (g.ev.tc !== 'standard' || g.p < 2) continue;   // forfeits don't count
    for (const [id, name, title, rating] of [[g.wi, g.w, g.wt, g.we], [g.bi, g.b, g.bt, g.be]]) {
      if (!id) continue;
      let p = by.get(id);
      if (!p) by.set(id, p = { id, name, title, rating: rating || 0, games: 0, decisive: 0, draws: 0, drawMoves: 0, short: 0 });
      if (!p.rating && rating) p.rating = rating;
      p.games++;
      if (g.res === '1/2-1/2') {
        const m = Math.ceil(g.p / 2);
        p.draws++;
        p.drawMoves += m;
        if (m < 30) p.short++;
      } else p.decisive++;
    }
  }
  const rows = [];
  for (const p of by.values()) {
    if (p.games < MIN_GAMES) continue;
    p.share = p.decisive / p.games;
    p.drawLen = p.draws ? p.drawMoves / p.draws : null;
    const fought = p.draws ? Math.min(p.drawLen, FULL_DRAW) / FULL_DRAW : 1;
    p.score = Math.round(100 * (0.7 * p.share + 0.3 * fought));
    rows.push(p);
  }
  return rows.sort((a, b) => b.score - a.score || b.games - a.games);
}

function render(all) {
  const floor = +state.floor;
  const rows = all.filter(p => p.rating >= floor);
  if (!rows.length) {
    out.replaceChildren(el('p', 'label', `No one with ${MIN_GAMES} or more classical games at this level yet`));
    return;
  }
  const trs = rows.map((p, i) => {
    const tr = el('tr');
    tr.append(td('pos mono', i + 1));
    tr.append(nameCell(p.title, display(p.name), playerHref(p.id)));
    tr.append(td('num mono dim', p.rating || '–'));
    tr.append(td('num mono dim', p.games));
    tr.append(td('num mono', Math.round(p.share * 100) + '%'));
    tr.append(td('num mono dim', p.drawLen ? Math.round(p.drawLen) : '–'));
    tr.append(td('num mono dim', p.short || '–'));
    const c = el('td', 'num mono pts sp-score');
    c.append(el('span', null, p.score));
    const b = el('span', 'odds-bar');
    b.style.setProperty('--w', p.score + '%');
    c.append(b);
    tr.append(c);
    return tr;
  });
  out.replaceChildren(table([['#'], ['Player'], ['Rating', true], ['Games', true], ['Decisive', true], ['Draw length', true], ['Under 30', true], ['Spirit', true]], trs, 'rank sp-table'));
}

loadGames().then(({ games }) => {
  const all = tally(games);
  const pick = el('div', 'chips');
  chips(pick, [['2700', '2700+'], ['2600', '2600+'], ['2500', '2500+'], ['0', 'Everyone']], state.floor, v => {
    state.floor = v;
    setParam('floor', v === '2600' ? null : v);
    render(all);
  }, 'Rating');
  bar.replaceChildren(pick);
  render(all);
  const classical = games.filter(g => g.ev.tc === 'standard').length;
  note.textContent = `${classical.toLocaleString('en')} classical games since ${firstDay(games)} · players with ${MIN_GAMES}+ games`;
}).catch(() => { note.textContent = "Couldn't load the games, try again in a minute"; });
