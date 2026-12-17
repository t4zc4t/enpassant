// biggest wins by the lower-rated player, from the games we've saved
import { el } from '/assets/board.js';
import { pager } from '/assets/layout.js';
import { chips, display, eventShort, fmtDate, gameHref, loadGames, monthName, moves, playerHref, select, setParam, table, TC, td } from '/assets/data.js';
import { bars, card, columns, count, side, stats } from '/assets/frame.js';

const page = document.getElementById('upsets');
const note = page.querySelector('.data-note');
const bar = page.querySelector('.data-bar');
const out = page.querySelector('.data-out');
const MIN_GAP = 100;

const q = new URLSearchParams(location.search);
const state = { tc: q.get('tc') || 'all', month: q.get('month') || 'all', event: q.get('event') || 'all' };

function upsets(games) {
  const list = [];
  for (const g of games) {
    if (!g.we || !g.be || g.res === '1/2-1/2' || g.p < 2) continue;   // no forfeits
    const whiteWon = g.res === '1-0';
    const gap = whiteWon ? g.be - g.we : g.we - g.be;
    if (gap >= MIN_GAP) list.push({ g, gap, whiteWon });
  }
  return list.sort((a, b) => b.gap - a.gap);
}

function render(all, events) {
  const rows = all.filter(({ g }) =>
    (state.tc === 'all' || g.ev.tc === state.tc) &&
    (state.month === 'all' || (g.d || '').startsWith(state.month)) &&
    (state.event === 'all' || g.t === state.event));
  glance(rows);
  if (!rows.length) {
    out.replaceChildren(el('p', 'label', 'None yet'));
    return;
  }
  const trs = rows.map(({ g, gap, whiteWon }) => {
    const tr = el('tr');
    const [wName, wId, wR, wT, lName, lId, lR, lT] = whiteWon
      ? [g.w, g.wi, g.we, g.wt, g.b, g.bi, g.be, g.bt]
      : [g.b, g.bi, g.be, g.bt, g.w, g.wi, g.we, g.wt];
    tr.append(td('num mono pts', '+' + gap));
    // name on top, title and rating under it, so the table fits beside the charts
    const who = (title, name, id, rating) => {
      const c = el('td', 'who two');
      const a = el(id ? 'a' : 'span', 'two-a' + (id ? ' dlink' : ''), display(name));
      if (id) a.href = playerHref(id);
      const b = el('span', 'two-b mono');
      if (title) b.append(el('span', 'ttl', title));
      b.append(document.createTextNode(rating || '–'));
      c.append(a, b);
      return c;
    };
    tr.append(who(wT, wName, wId, wR), who(lT, lName, lId, lR));
    const ev = el('td', 'two up-ev');
    // the event name opens the game
    const evName = el('a', 'two-a text-link', eventShort(g.ev.name));
    evName.href = gameHref(g);
    evName.title = g.ev.name;
    ev.append(evName, el('span', 'two-b mono', `${fmtDate(g.d)} · ${moves(g)} moves`));
    tr.append(ev);
    return tr;
  });
  const box = table([['Gap', true], ['Winner'], ['Beat'], ['Game']], trs, 'rank up-table');
  box.classList.add('spoil');
  out.replaceChildren(box, pager(box, { per: 16 }));
}

// the numbers behind the upsets on show
function glance(rows) {
  const top = rows[0];
  const avg = rows.length ? Math.round(rows.reduce((t, r) => t + r.gap, 0) / rows.length) : 0;
  const black = rows.filter(r => !r.whiteWon).length;
  const big = rows.filter(r => r.gap >= 300).length;
  stats([
    { k: 'Upsets', v: rows.length, s: `${MIN_GAP}+ points apart` },
    { k: 'Biggest gap', v: top ? '+' + top.gap : '–', s: top ? `In ${moves(top.g)} moves` : '' },
    { k: 'Average gap', v: rows.length ? '+' + avg : '–', s: `${big} by 300 or more` },
    { k: 'Won with Black', v: rows.length ? Math.round(100 * black / rows.length) + '%' : '–', s: `${black} of ${rows.length}` },
  ]);
  const bins = [['100', 100, 200], ['200', 200, 300], ['300', 300, 400], ['400', 400, 500], ['500+', 500, 1e9]];
  side(
    card('Gap in points', columns(bins.map(([k, a, b]) => [k, rows.filter(r => r.gap >= a && r.gap < b).length]))),
    card('By time control', bars(Object.entries(TC).map(([tc, label]) => [label, rows.filter(r => r.g.ev.tc === tc).length]).filter(r => r[1]))),
    card('Most upsets', bars(count(rows, r => eventShort(r.g.ev.name)).slice(0, 5)), 'By event'),
  );
}

function controls(all, games, events) {
  bar.replaceChildren();
  const tcs = el('div', 'chips');
  chips(tcs, [['all', 'All'], ...Object.entries(TC)], state.tc, v => { state.tc = v; setParam('tc', v === 'all' ? null : v); render(all, events); }, 'Time control');
  const months = [...new Set(games.map(g => (g.d || '').slice(0, 7)).filter(Boolean))].sort().reverse();
  const mSel = select('Month', [['all', 'Every month'], ...months.map(m => [m, monthName(m)])], state.month, v => { state.month = v; setParam('month', v === 'all' ? null : v); render(all, events); });
  const evs = Object.entries(events).sort((a, b) => a[1].name.localeCompare(b[1].name));
  const eSel = select('Event', [['all', 'Every event'], ...evs.map(([id, e]) => [id, e.name.replace(' | ', ' · ')])], state.event, v => { state.event = v; setParam('event', v === 'all' ? null : v); render(all, events); });
  bar.append(tcs, mSel, eSel);
}

loadGames().then(({ events, games }) => {
  const all = upsets(games);
  controls(all, games, events);
  render(all, events);
  note.textContent = '';
}).catch(() => { note.textContent = "Couldn't load, try again soon"; });

