// switches the rankings table between time controls and lists, data from /data/rankings.json
import { pager } from '/assets/layout.js';
import { bars, card, columns, count, side, stats } from '/assets/frame.js';

(function () {
  const body = document.getElementById('rank-body');
  const note = document.getElementById('rank-note');
  if (!body) return;
  const LIST_NAMES = { open: 'Open', women: 'Women', juniors: 'Juniors', girls: 'Girls', india: 'India' };
  const CONTROL_NAMES = { standard: 'Standard', rapid: 'Rapid', blitz: 'Blitz' };
  const state = { control: 'standard', list: 'open' };
  let data = null;

  // the choice lives in the address so a link opens the same table
  const params = new URLSearchParams(location.search);
  if (CONTROL_NAMES[params.get('tc')]) state.control = params.get('tc');
  if (LIST_NAMES[params.get('list')]) state.list = params.get('list');

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  };

  function move(r) {
    if (r.was === null || r.was === undefined) return null;
    if (r.was === 0) return el('span', 'mv mv-new', 'new');
    const d = r.was - r.rank;
    if (d === 0) return el('span', 'mv', '–');
    return el('span', d > 0 ? 'mv mv-up' : 'mv mv-down', (d > 0 ? '▲' : '▼') + Math.abs(d));
  }

  function render() {
    const rows = data.lists[state.control][state.list];
    const showMove = rows.some(r => r.was !== null && r.was !== undefined);
    document.querySelectorAll('[data-col="move"]').forEach(n => { n.hidden = !showMove; });
    body.replaceChildren(...rows.map(r => {
      const tr = el('tr');
      tr.append(el('td', 'pos mono', r.rank));
      const mv = el('td', 'mono');
      mv.dataset.col = 'move';
      mv.hidden = !showMove;
      const m = move(r);
      if (m) mv.append(m);
      tr.append(mv);
      const who = el('td', 'who');
      if (r.title) who.append(el('span', 'ttl', r.title));
      const a = el('a', 'dlink', r.name);
      a.href = 'https://ratings.fide.com/profile/' + r.id;
      a.rel = 'noopener';
      a.target = '_blank';
      who.append(a);
      tr.append(who);
      tr.append(el('td', 'fed mono', r.fed));
      tr.append(el('td', 'num mono pts', r.rating));
      tr.append(el('td', 'num mono dim', r.games || '–'));
      tr.append(el('td', 'num mono dim', r.born || '–'));
      return tr;
    }));
    const box = body.closest('.table-box');
    box.nextElementSibling?.classList.contains('pager') && box.nextElementSibling.remove();
    box.style.minHeight = ''; delete box.dataset.fixed;
    box.after(pager(box, { per: 24, key: 'rank:' + state.control + state.list }));
    note.textContent = CONTROL_NAMES[state.control] + ' · ' + LIST_NAMES[state.list] +
      ' · FIDE list, ' + data.period;
    glance(rows);
    document.querySelectorAll('[data-tc]').forEach(b => {
      const on = b.dataset.tc === state.control;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on);
    });
    document.querySelectorAll('[data-list]').forEach(b => {
      const on = b.dataset.list === state.list;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on);
    });
  }

  // the numbers behind the list on show
  function glance(rows) {
    const avg = list => list.length ? Math.round(list.reduce((s, r) => s + r.rating, 0) / list.length) : '–';
    const feds = count(rows, r => r.fed);
    const young = rows.filter(r => r.born >= 2000).length;
    const born = rows.map(r => r.born).filter(Boolean);
    stats([
      { k: 'Average', v: avg(rows), s: `Top ${rows.length}` },
      { k: 'Top 10 average', v: avg(rows.slice(0, 10)), s: `${rows[0]?.rating - rows[rows.length - 1]?.rating || 0} points first to last` },
      { k: 'Nations', v: feds.length, s: `${feds[0]?.[1] || 0} from the biggest` },
      { k: 'Born 2000 on', v: young, s: born.length ? `Youngest born ${Math.max(...born)}` : '' },
    ]);
    const decades = [['70s', 1970], ['80s', 1980], ['90s', 1990], ['00s', 2000], ['10s', 2010]];
    const ages = decades.map(([label, d], i) => [label, born.filter(b => (i ? b >= d : true) && (i < decades.length - 1 ? b < d + 10 : true)).length]);
    // fifty-point bands down from the top rating
    const top = Math.floor((rows[0]?.rating || 0) / 50) * 50;
    const bands = [0, 1, 2].map(i => {
      const lo = top - 50 * i;
      return [i ? `${lo}–${lo + 49}` : `${lo}+`, rows.filter(r => r.rating >= lo && (i ? r.rating < lo + 50 : true)).length];
    });
    bands.push([`Under ${top - 100}`, rows.filter(r => r.rating < top - 100).length]);
    side(
      card('Nations', bars(feds.slice(0, 8)), `${feds.length} in all`),
      card('Rating bands', bars(bands.filter(b => b[1]))),
      card('Born in the', columns(ages)),
    );
  }

  function pick(key, value) {
    state[key] = value;
    const q = new URLSearchParams();
    if (state.control !== 'standard') q.set('tc', state.control);
    if (state.list !== 'open') q.set('list', state.list);
    history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : ''));
    render();
  }

  document.querySelectorAll('[data-tc]').forEach(b => b.addEventListener('click', () => pick('control', b.dataset.tc)));
  document.querySelectorAll('[data-list]').forEach(b => b.addEventListener('click', () => pick('list', b.dataset.list)));

  fetch('/data/rankings.json')
    .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(d => { data = d; render(); })
    .catch(() => {
      const box = body.closest('.table-box');
      box.after(pager(box, { per: 24 }));
      note.textContent = "Couldn't load the latest list, showing the standard open list from the last build."; });
})();
