// one game, full size: step through it, read every move, follow it live
import { API, el, nice, short, get, gameLink, isId, roundData, lichessLink } from '/assets/board.js';
import { Viewer, readGame } from '/assets/viewer.js';
import { streamFor, watchPanel } from '/assets/broadcast.js';
import { ClockChart } from '/assets/clocks.js';
import { shareButton } from '/assets/sharecard.js';
import { onlineEvents, eventGames, matchesOf, liveOf, gameUrl, gamePgn, eventHref } from '/assets/online.js';

const page = document.getElementById('game');
const params = new URLSearchParams(location.search);
const roundId = params.get('round');
const gameId = params.get('game');
// came here from Watch the live broadcast
const watching = params.get('watch') === '1';
if (watching) {
  params.delete('watch');
  history.replaceState(null, '', `${location.pathname}?${params}`);
}

const head = {
  event: page.querySelector('.game-event'),
  title: page.querySelector('.game-title'),
  status: page.querySelector('.game-status'),
};

function fail(text) {
  head.title.textContent = 'Game not found';
  head.status.textContent = text;
  page.classList.add('ready');
}

function status(h, live) {
  const bits = [];
  if (live) bits.push(el('span', 'tag live', 'Live'));
  else if (h.Result && h.Result !== '*') {
    const word = h.Result === '1-0' ? `${short(h.White)} won` : h.Result === '0-1' ? `${short(h.Black)} won` : 'Drawn';
    bits.push(el('span', 'tag', 'Finished'), el('span', 'spoil', `${word} · ${h.Result.replace(/1\/2/g, '½')}`));
  }
  if (h.Opening) bits.push(el('span', 'game-opening', h.Opening));
  head.status.replaceChildren(...bits);
}

// the rest of the round, to hop between boards
function others(data) {
  try {
    const box = page.querySelector('.game-others');
    const links = data.games.filter(g => g.id !== gameId).map(g => {
      const a = el('a', 'chip-link');
      a.href = gameLink(roundId, g.id);
      const [w, b] = g.players || [];
      a.append(el('span', '', `${short(w && w.name)} – ${short(b && b.name)}`));
      if (g.status && g.status !== '*') a.append(el('b', 'mono spoil', g.status.replace(/1\/2/g, '½')));
      else a.append(el('i', 'dot'));
      return a;
    });
    if (links.length) {
      box.querySelector('.game-others-list').replaceChildren(...links);
      box.hidden = false;
    }
  } catch (e) { /* the page works without it */ }
}

// a finished game from an online knockout, with the rest of its match to hop between
async function onlineGame() {
  const evId = params.get('cc'), gid = params.get('g') || '', month = params.get('m') || '';
  const users = [params.get('u'), params.get('v')];
  const ev = (await onlineEvents()).find(e => e.id === evId);
  if (!ev || !/^\d{6,15}$/.test(gid) || !/^\d{4}-\d{2}$/.test(month)) return fail('This link is missing the game it should open.');
  let game;
  try { game = readGame(await gamePgn(ev, gid, month, users)); }
  catch (e) { return fail("This game couldn't be loaded just now."); }
  const h = game.headers;
  document.title = `${nice(h.White)} vs ${nice(h.Black)} · EnPassant`;
  head.title.textContent = `${short(h.White)} vs ${short(h.Black)}`;
  head.event.textContent = ev.name;
  head.event.href = eventHref(ev);
  status(h, false);
  page.querySelector('.game-clock').classList.add('spoil');
  const viewer = new Viewer(page.querySelector('.game-viewer'), { speed: 1500, engine: true });
  const clocks = new ClockChart(page.querySelector('.game-clock'), i => { viewer.stop(); viewer.go(i); });
  viewer.onPaint = (i, g) => clocks.show(i, g);
  shareButton(page.querySelector('.game-share'), () => ({ game: viewer.game, index: viewer.index, live: false, link: location.href }));
  viewer.load(game, { at: 'end' });
  page.classList.add('ready');
  try {
    const all = matchesOf(ev, await eventGames(ev));
    const m = all.find(x => x.games.some(g => g.id === gid));
    if (!m) return;
    // while this match is on, the page carries the stream
    liveOf(ev, all).then(async on => {
      if (on && on.a === m.a && on.b === m.b && on.from === m.from) watchPanel(page.querySelector('.game-watch'), await streamFor(ev.name), true, { open: watching });
    }).catch(() => {});
    const g = m.games.find(x => x.id === gid);
    head.event.textContent = `${ev.name} · ${m.roundName} · game ${g.n}, ${g.part}`;
    const box = page.querySelector('.game-others');
    box.querySelector('.panel-title').textContent = 'Other games in this match';
    box.querySelector('.game-others-list').replaceChildren(...m.games.filter(x => x.id !== gid).map(x => {
      const a = el('a', 'chip-link');
      a.href = gameUrl(ev, x);
      a.append(el('span', '', `Game ${x.n}`), el('b', 'mono', x.part));
      return a;
    }));
    box.hidden = false;
  } catch (e) { /* the page works without it */ }
}

(async () => {
  if (params.has('cc')) return onlineGame();
  if (!isId(roundId) || !isId(gameId)) return fail('This link is missing the game it should open.');
  const url = `${API}/study/${roundId}/${gameId}.pgn?clocks=true`;
  let game, round;
  try {
    round = await roundData(roundId);
    game = readGame(await get(url, 'pgn'));
  } catch (e) { return fail("Lichess didn't have this game, or couldn't be reached just now."); }

  const h = game.headers;
  const live = !h.Result || h.Result === '*';
  document.title = `${nice(h.White)} vs ${nice(h.Black)} · EnPassant`;
  head.title.textContent = `${short(h.White)} vs ${short(h.Black)}`;
  head.event.textContent = [h.BroadcastName || h.Event, h.Round ? `round ${h.Round.split('.')[0]}` : ''].filter(Boolean).join(' · ');
  head.event.href = lichessLink(h.BroadcastURL) || `/events?id=${encodeURIComponent(round.tour.id)}`;
  status(h, live);
  // the clock chart shows how a finished game ends, so it's hidden in spoiler-free mode
  if (!live) page.querySelector('.game-clock').classList.add('spoil');

  streamFor(h.BroadcastName || h.Event).then(s => watchPanel(page.querySelector('.game-watch'), s, live, { open: watching }));
  const viewer = new Viewer(page.querySelector('.game-viewer'), { speed: 1800, engine: true });
  const clocks = new ClockChart(page.querySelector('.game-clock'), i => { viewer.stop(); viewer.go(i); });
  viewer.onPaint = (i, g) => clocks.show(i, g);
  shareButton(page.querySelector('.game-share'), () => ({ game: viewer.game, index: viewer.index, live: viewer.live, link: location.href }));
  viewer.load(game, { at: 'end', live });
  page.classList.add('ready');
  others(round);
  // the round's live data says how long the player to move has been thinking
  const thinkTime = async (r = null) => {
    try {
      r = r || await roundData(roundId);
      const g = r.games.find(x => x.id === gameId);
      if (g && g.status === '*') viewer.setThink(g.thinkTime);
    } catch (e) { /* the clock just counts from now */ }
  };
  if (live) thinkTime(round);

  if (live) {
    const poll = async () => {
      if (!document.hidden) {
        try {
          const g = readGame(await get(url, 'pgn'));
          viewer.update(g);
          if (g.headers.Result && g.headers.Result !== '*') { status(g.headers, false); viewer.live = false; viewer.paint(); return; }
          thinkTime();
        } catch (e) { /* next time */ }
      }
      setTimeout(poll, 8000);
    };
    setTimeout(poll, 8000);
  }
})();
