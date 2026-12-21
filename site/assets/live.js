// homepage and live page: the featured game up top, the other live games as cards
import { API, Board, START, el, nice, short, human, eventName, get, gameLink, lichessLink, fmtClock, untilText, ratingChange } from '/assets/board.js';
import { births } from '/assets/rating.js';
import { Viewer, readGame } from '/assets/viewer.js';
import { fillRows, pager } from '/assets/layout.js';
import { stats } from '/assets/frame.js';
import { streamFor, watchPanel, watchLink } from '/assets/broadcast.js';
import { onlineLive, liveOf, eventGames, matchesOf, gameUrl, gamePgn, eventHref, monthOf, scoreLine } from '/assets/online.js';

// birth years for junior K, loaded only once a finished game needs them
let born = null;
function bornOf(id) {
  if (!born) { born = new Map(); births().then(m => { born = m; }); }
  return born.get(String(id));
}

const B = API + '/broadcast';
const firstGame = pgn => pgn.split(/\n\n(?=\[Event )/)[0];
const gameIdOf = h => (h.GameURL || '').split('/').pop();

/* ---------------- the featured game ---------------- */

const stage = document.getElementById('stage');
const S = { info: null, viewer: null, nextAt: null, online: false };

function pickFeatured(top) {
  const active = (top.active || []).filter(b => b.round && human(b));
  active.sort((a, b) => (b.tour.tier || 0) - (a.tour.tier || 0));
  return active.find(b => /world chess championship|candidates/i.test(b.tour.name))
    || active.find(b => b.round.ongoing) || active[0] || null;
}

// both buttons go to the game page: Open full game as it is, Watch with the video open
const openHref = () => stage.querySelector('.stage-open').getAttribute('href');
function setOpen(href) {
  stage.querySelector('.stage-open').href = href;
  const watch = stage.querySelector('a.watch-btn');
  if (watch) watch.href = watchLink(href);
}

function stageText(status) {
  stage.querySelector('.stage-status').replaceChildren(...status);
}

async function startStage(top) {
  const big = pickFeatured(top);
  if (!big) { stage.hidden = true; return; }
  S.info = big;
  const ev = stage.querySelector('.stage-event');
  ev.textContent = eventName(big);
  ev.href = lichessLink(big.round.url) || '/events';
  S.viewer = new Viewer(stage.querySelector('.stage-viewer'), { speed: 2800, engine: true });
  streamFor(big.tour.name).then(s => watchPanel(stage.querySelector('.stage-watch'), s, !!big.round.ongoing, { link: openHref }));

  if (big.round.ongoing) {
    const pgn = firstGame(await get(`${B}/round/${big.round.id}.pgn`, 'pgn'));
    const game = readGame(pgn);
    const gid = gameIdOf(game.headers);
    stage.querySelector('.stage-title').textContent = `${short(game.headers.White)} vs ${short(game.headers.Black)}`;
    setOpen(gameLink(big.round.id, gid));
    const finished = h => [el('span', 'tag', 'Finished'), el('span', '', big.round.name), el('span', 'spoil', h.Result.replace(/1\/2/g, '½'))];
    const over = h => h.Result && h.Result !== '*';
    if (over(game.headers)) {
      // the round is on, but its first board has already finished
      stageText(finished(game.headers));
      S.viewer.load(game, { at: 'end' });
      stage.classList.add('ready');
      return;
    }
    stageText([el('span', 'tag live', 'Live'), el('span', '', big.round.name)]);
    S.viewer.load(game, { at: 'end', live: true });
    const thinkTime = async () => {
      try {
        const r = await get(`${B}/-/-/${big.round.id}`);
        const g = r.games.find(x => x.id === gid);
        if (g && g.status === '*') S.viewer.setThink(g.thinkTime);
        // before the first move, the rest of the round fills the move list
        S.viewer.setWaiting(r.games.filter(x => x.id !== gid).slice(0, 12).map((x, i) => {
          const [w, b] = x.players || [{}, {}];
          const li = el('li', 'vw-pair');
          li.append(el('span', 'vw-no', `${i + 2}.`), el('span', 'vw-pw', nice(w.name)), el('span', 'mono dim', w.rating || ''),
            el('span', 'vw-pb', nice(b.name)), el('span', 'mono dim', b.rating || ''));
          return li;
        }));
      } catch (e) { /* the clock just counts from now */ }
    };
    thinkTime();
    stage.classList.add('ready');
    const poll = async () => {
      if (!document.hidden) {
        try {
          const g = readGame(await get(`${API}/study/${big.round.id}/${gid}.pgn?clocks=true`, 'pgn'));
          S.viewer.update(g);
          if (over(g.headers)) {
            stageText(finished(g.headers));
            return;
          }
          thinkTime();
        } catch (e) { /* try again next time */ }
      }
      setTimeout(poll, 8000);
    };
    setTimeout(poll, 8000);
    return;
  }

  // between games: the last game, played through slowly, and a countdown to the next one
  const tour = await get(`${B}/${big.tour.id}`);
  const rounds = tour.rounds || [];
  const done = rounds.filter(r => r.finished);
  const next = rounds.find(r => !r.finished && r.startsAt);
  S.nextAt = next ? next.startsAt : null;
  const parts = [];
  if (done.length) {
    const last = done[done.length - 1];
    const game = readGame(firstGame(await get(`${B}/round/${last.id}.pgn`, 'pgn')));
    const h = game.headers;
    const word = h.Result === '1-0' ? `${short(h.White)} won` : h.Result === '0-1' ? `${short(h.Black)} won` : 'drawn';
    stage.querySelector('.stage-title').textContent = `${short(h.White)} vs ${short(h.Black)}`;
    setOpen(gameLink(last.id, gameIdOf(h)));
    parts.push(el('span', 'tag', 'Replay'), el('span', '', `${last.name}, `), el('span', 'spoil', word));
    S.viewer.load(game, { at: 'start' });
    S.viewer.play();
  } else {
    stage.querySelector('.stage-open').hidden = true;
  }
  if (S.nextAt) {
    const when = new Date(S.nextAt).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
    const n = el('span', 'next');
    n.append(`${next.name} in `, el('b', 'count mono', untilText(S.nextAt)), ` · ${when}`);
    parts.push(n);
    const wait = S.nextAt - Date.now() + 90000;
    if (wait > 0 && wait < 2 ** 31) setTimeout(() => location.reload(), wait);
  }
  stageText(parts);
  stage.classList.add('ready');
}

// an online match: each game plays through on the board as soon as it's finished, then the next one
async function startOnline({ ev, m }) {
  const evLink = stage.querySelector('.stage-event');
  evLink.textContent = ev.name;
  evLink.href = eventHref(ev);
  S.viewer = new Viewer(stage.querySelector('.stage-viewer'), { speed: 1500, engine: true });
  streamFor(ev.name).then(s => watchPanel(stage.querySelector('.stage-watch'), s, true, { link: openHref }));
  const same = x => x.a === m.a && x.b === m.b && x.from === m.from;
  let shown = null;
  let latest = m;
  // while it's on, the stream has the real score; the lists only hold finished games, so the one being played is the next
  const label = match => stageText(match.live
    ? [el('span', 'tag live', 'Live'), el('span', '', `${match.roundName} · game ${Math.max(latest.games.length, match.games.length) + 1}`)]
    : [el('span', 'tag', 'Finished'), el('span', '', match.roundName), el('span', 'spoil mono', scoreLine(match.sa, match.sb))]);
  const show = async match => {
    const g = match.games[match.games.length - 1];
    const game = readGame(await gamePgn(ev, g.id, monthOf(g), [g.w, g.b]));
    shown = g.id;
    stage.querySelector('.stage-title').textContent = `${short(match.nameA)} vs ${short(match.nameB)}`;
    setOpen(gameUrl(ev, g));
    label(match);
    S.viewer.load(game, { at: 'start' });
    S.viewer.play();
  };
  // the newest game can take a minute to be readable; the one before stands in until then
  try { await show(m); }
  catch (e) { await show({ ...m, games: m.games.slice(0, -1) }); }
  stage.classList.add('ready');
  const poll = async () => {
    if (!document.hidden) {
      try {
        const all = matchesOf(ev, await eventGames(ev, { fresh: true }));
        const on = await liveOf(ev, all);
        latest = all.find(same) || latest;
        latest.live = !!on && same(on);
      } catch (e) { /* next time */ }
    }
    const last = latest.games[latest.games.length - 1];
    // a newer game waits until the one on the board has played through, unless someone is stepping through it
    const idle = !S.viewer.timer && S.viewer.index === S.viewer.game.steps.length;
    if (last.id !== shown && idle) await show(latest).catch(() => {});
    else if (last.id === shown) label(latest);
    if (latest.live || last.id !== shown) setTimeout(poll, 30000);
  };
  setTimeout(poll, 30000);
}

setInterval(() => {
  const c = stage && stage.querySelector('.stage-status .count');
  if (c && S.nextAt) c.textContent = untilText(S.nextAt);
}, 1000);

/* ---------------- homepage: what else is on, and the GM form ---------------- */

const onNow = document.getElementById('live-now');

function fillOnNow(top, on) {
  if (!onNow) return;
  const skip = S.info && S.info.tour.id;
  const live = (top?.active || []).filter(b => b.round && b.round.ongoing && human(b) && (b.tour.tier || 0) >= 3 && b.tour.id !== skip)
    .sort((a, b) => (b.tour.tier || 0) - (a.tour.tier || 0)).slice(0, 4);
  // an online match goes first, unless the big board already shows it
  const extra = [];
  if (on && !S.online) {
    const a = el('a', 'ln-row');
    a.href = eventHref(on.ev);
    a.append(el('span', 'tag live', 'Live'), el('span', 'ln-name', on.ev.name),
      el('span', 'ln-round', `${on.m.roundName}: ${short(on.m.nameA)} vs ${short(on.m.nameB)}`));
    extra.push(a);
    live.splice(3);
  }
  const soon = (top?.upcoming || []).filter(b => human(b) && (b.tour.tier || 0) >= 4).slice(0, 4 - live.length - extra.length);
  const rows = [...live.map(b => [b, true]), ...(live.length || extra.length ? [] : soon.map(b => [b, false]))];
  if (!rows.length && !extra.length) return;
  onNow.querySelector('.ln-list').replaceChildren(...extra, ...rows.map(([b, isLive]) => {
    const a = el('a', 'ln-row');
    a.href = `/events?id=${b.tour.id}`;
    a.append(el('span', isLive ? 'tag live' : 'tag', isLive ? 'Live' : 'Soon'),
      el('span', 'ln-name', b.tour.name.split(' | ')[0]),
      el('span', 'ln-round', isLive ? (b.round?.name || '') : (b.tour.dates ? 'in ' + untilText(b.tour.dates[0]) : '')));
    return a;
  }));
  if (!live.length && !extra.length) onNow.querySelector('h2').textContent = 'Coming up';
  onNow.hidden = false;
}

const gmForm = document.getElementById('gm-form');
if (gmForm) gmForm.addEventListener('submit', e => {
  e.preventDefault();
  const user = gmForm.querySelector('input').value.trim();
  if (/^[A-Za-z0-9_-]{2,30}$/.test(user)) location.href = `/match?user=${encodeURIComponent(user)}`;
  else gmForm.querySelector('input').focus();
});

/* ---------------- the other live games ---------------- */

const grid = document.getElementById('live');
const G = { rounds: [], games: new Map(), fetchedAt: 0, cards: new Map() };

function remaining(g, side) {
  const p = g.players && g.players[side];
  if (!p || p.clock == null) return null;
  let secs = p.clock / 100;
  const toMove = (g.fen || '').split(' ')[1] === 'b' ? 1 : 0;
  if (g.status === '*' && toMove === side) secs -= (g.thinkTime || 0) + (Date.now() - G.fetchedAt) / 1000;
  return Math.max(0, secs);
}

function playerRow(side) {
  const row = el('div', 'gp');
  row.dataset.side = side;
  row.append(el('span', 'gp-title'), el('span', 'gp-name'), el('span', 'gp-rating mono'), el('span', 'gp-delta mono'), el('span', 'gp-clock mono'));
  return row;
}

function makeCard(g) {
  const c = el('a', 'gcard');
  c.href = gameLink(g.info.round.id, g.id);
  const head = el('div', 'gcard-head');
  head.append(el('span', 'gcard-event', eventName(g.info)), el('span', 'gcard-round', g.info.round.name));
  const boardBox = el('div', 'gcard-board');
  const open = el('span', 'gcard-open', 'Open game');
  c.append(head, playerRow(1), boardBox, playerRow(0), open);
  return { el: c, board: new Board(boardBox), fen: null };
}

function fillCard(card, g) {
  const live = g.status === '*';
  card.el.classList.toggle('is-live', live);
  const toMove = (g.fen || '').split(' ')[1] === 'b' ? 1 : 0;
  card.el.setAttribute('aria-label', `${nice((g.players[0] || {}).name)} against ${nice((g.players[1] || {}).name)}, open the game`);
  card.el.querySelectorAll('.gp').forEach(row => {
    const side = Number(row.dataset.side);
    const p = (g.players || [])[side] || {};
    const other = (g.players || [])[1 - side] || {};
    row.querySelector('.gp-title').textContent = p.title || '';
    row.querySelector('.gp-name').textContent = nice(p.name);
    const rating = row.querySelector('.gp-rating');
    rating.textContent = p.rating || '';
    rating.title = p.fed || '';
    const delta = row.querySelector('.gp-delta');
    const clock = row.querySelector('.gp-clock');
    if (!live && g.status) {
      const res = g.status.split('-')[side];
      const score = res === '1' ? 1 : res === '0' ? 0 : 0.5;
      const ch = ratingChange(p.rating, other.rating, score, g.info?.tour?.info?.fideTC, bornOf(p.fideId));
      delta.textContent = ch == null ? '' : (ch >= 0 ? '+' : '−') + Math.abs(ch).toFixed(1);
      delta.title = "Rating change, worked out with FIDE's formula";
      delta.className = 'gp-delta mono ' + (ch > 0.05 ? 'up' : ch < -0.05 ? 'down' : '');
      clock.textContent = res;
      clock.classList.add('res', 'spoil');
      delta.classList.add('spoil');
    } else {
      delta.textContent = '';
      clock.classList.remove('res', 'spoil');
      clock.textContent = fmtClock(remaining(g, side));
    }
    row.classList.toggle('turn', live && toMove === side);
  });
  if (card.fen !== g.fen) {
    let slide = null;
    if (card.fen && g.lastMove && g.lastMove.length >= 4) {
      const prev = new Map(card.board.pieces(card.fen).map(p => [p.sq, p.code]));
      slide = { from: g.lastMove.slice(0, 2), to: g.lastMove.slice(2, 4) };
      if (prev.has(slide.to)) slide.taken = slide.to;
    }
    card.board.set(g.fen || START, slide);
    if (g.lastMove && g.lastMove.length >= 4) card.board.mark(g.lastMove.slice(0, 2), g.lastMove.slice(2, 4));
    card.fen = g.fen;
  }
}

async function pullGrid() {
  const results = await Promise.allSettled(G.rounds.map(b => get(`${B}/${b.tour.slug}/${b.round.slug}/${b.round.id}`)));
  G.games.clear();
  results.forEach((res, i) => {
    if (res.status !== 'fulfilled') return;
    res.value.games.forEach(g => { if (g.fen) G.games.set(g.id, { ...g, info: G.rounds[i] }); });
  });
  G.fetchedAt = Date.now();
}

// boards that all fit side by side share one row; otherwise four or so to a row, and a short
// last page spreads its boards over the row instead of stretching one or leaving a gap
const fitAll = box => Math.floor((box.clientWidth + 18) / 228);
const perRow = box => (G.count || 0) <= fitAll(box) ? Math.max(1, G.count) : Math.max(1, Math.floor((box.clientWidth + 18) / 298));
function fitCols(box) {
  const shown = [...box.children].filter(x => !x.classList.contains('extra')).length;
  const n = Math.max(1, Math.min(shown || 1, perRow(box)));
  const want = (G.count || 0) > 1 ? `repeat(${n}, minmax(0, 1fr))` : '';
  if (box.style.gridTemplateColumns !== want) box.style.gridTemplateColumns = want;
}

function drawGrid() {
  const max = Number(grid.dataset.boards || 3);
  const list = [...G.games.values()].sort((a, b) =>
    ((b.info.tour.tier || 0) - (a.info.tour.tier || 0)) || ((b.status === '*') - (a.status === '*'))).slice(0, max);
  const wanted = new Set(list.map(g => g.id));
  for (const id of [...G.cards.keys()]) if (!wanted.has(id)) G.cards.delete(id);
  const nodes = list.map(g => {
    let card = G.cards.get(g.id);
    if (!card) { card = makeCard(g); G.cards.set(g.id, card); }
    fillCard(card, g);
    return card.el;
  });
  const box = grid.querySelector('.live-grid');
  box.replaceChildren(...nodes);
  if (max > 3) {
    G.count = nodes.length;
    fitCols(box);
    if (!G.fit) { G.fit = new ResizeObserver(() => fitCols(box)); G.fit.observe(box); }
    if (!G.pager) { G.pager = pager(box, { rows: 3, cols: () => perRow(box), hold: false, onShow: () => fitCols(box) }); box.after(G.pager); }
    G.pager.refresh();
    glance();
  } else fillRows(box);
  const n = [...G.games.values()].filter(g => g.status === '*').length;
  grid.querySelector('.live-note').textContent = !list.length
    ? 'No other top games on right now.'
    : (n ? `${n} ${n === 1 ? 'game' : 'games'} in play right now` : "Today's finished games") + (max <= 3 ? '. Click any board to open the game.' : '');
  grid.classList.add('ready');
}

// the numbers behind the boards on the live page
function glance() {
  const all = [...G.games.values()];
  const on = all.filter(g => g.status === '*');
  const ratings = all.flatMap(g => (g.players || []).map(p => p.rating)).filter(Boolean);
  const boardAvg = g => { const r = (g.players || []).map(p => p.rating).filter(Boolean); return r.length === 2 ? (r[0] + r[1]) / 2 : 0; };
  const top = all.reduce((m, g) => Math.max(m, boardAvg(g)), 0);
  stats([
    { k: 'In play', v: on.length, s: `${all.length - on.length} finished today` },
    { k: 'Events', v: G.rounds.length, s: 'With a round on' },
    { k: 'Average rating', v: ratings.length ? Math.round(ratings.reduce((t, x) => t + x, 0) / ratings.length) : '–', s: `${ratings.length} players` },
    { k: 'Top board', v: top ? Math.round(top) : '–', s: 'Average of the pair' },
  ]);
}

function pickRounds(top) {
  const active = (top.active || []).filter(b => b.round && b.round.ongoing && human(b) && (b.tour.tier || 0) >= 3);
  active.sort((a, b) => (b.tour.tier || 0) - (a.tour.tier || 0));
  // on the homepage the featured match already has the big board
  G.rounds = active.filter(b => !(stage && S.info && b.round.id === S.info.round.id)).slice(0, 5);
}

let lastTop = 0;
async function gridLoop(top) {
  try {
    if (!top && Date.now() - lastTop > 120000) top = await get(`${B}/top`);
    if (top) { pickRounds(top); lastTop = Date.now(); }
    await pullGrid();
    drawGrid();
  } catch (e) {
    if (!grid.classList.contains('ready')) {
      grid.querySelector('.live-note').textContent = "Couldn't reach Lichess just now, trying again shortly.";
      grid.classList.add('ready');
    }
  }
}

(async () => {
  let top = null, on = null;
  [top, on] = await Promise.all([
    get(`${B}/top`).catch(() => null),
    stage ? onlineLive().catch(() => null) : null,
  ]);
  if (stage) {
    const pick = top && pickFeatured(top);
    const broken = () => { stage.classList.add('ready'); stageText([el('span', '', "Couldn't load this game just now.")]); };
    // a title match keeps the big board; otherwise a live online match takes it
    // a match whose first game isn't in yet only gets its line under On now
    if (on && on.m.games.length && !(pick && /world chess championship|candidates/i.test(pick.tour.name))) {
      S.online = true;
      fillOnNow(top, on);
      startOnline(on).catch(broken);
    } else if (top) {
      // the featured pick is known straight away, so the grid can skip it
      S.info = pick;
      fillOnNow(top, on);
      startStage(top).catch(broken);
    } else {
      stage.hidden = true;
    }
  }
  if (grid) {
    await gridLoop(top || undefined);
    setInterval(() => { if (!document.hidden) gridLoop(); }, 10000);
    setInterval(() => {
      G.cards.forEach((card, id) => {
        const g = G.games.get(id);
        if (!g || g.status !== '*') return;
        card.el.querySelectorAll('.gp').forEach(row => {
          row.querySelector('.gp-clock').textContent = fmtClock(remaining(g, Number(row.dataset.side)));
        });
      });
    }, 1000);
  }
})();
