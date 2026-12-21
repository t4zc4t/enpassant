// online knockout events listed in chesscom.json: their games from our own server, grouped into matches
import { get, short } from '/assets/board.js';
import { pts } from '/assets/data.js';
import { streamFor, streamNow } from '/assets/broadcast.js';

const LIVE_GAP = 30 * 60000;    // a match counts as on while games keep arriving
const MATCH_GAP = 6 * 3600000;  // a longer pause starts a new match
const DAY = 86400000;

let config = null;
const months = new Map();       // event:month -> games

export function onlineEvents() {
  if (!config) config = get('/data/chesscom.json').then(d => d.events || []).catch(() => []);
  return config;
}

// events worth showing now: running, about to start or just finished
export const showing = (ev, now = Date.now()) => now > Date.parse(ev.start) - 7 * DAY && now < Date.parse(ev.end) + 14 * DAY;

// months the event has run in so far, as YYYY-MM (same rule as functions/api/chesscom.js)
export function monthsOf(ev, now = Date.now()) {
  const out = [];
  const end = Math.min(Date.parse(ev.end), now);
  const d = new Date(ev.start.slice(0, 7) + '-01T00:00:00Z');
  while (d.getTime() <= end) {
    out.push(d.toISOString().slice(0, 7));
    d.setUTCMonth(d.getUTCMonth() + 1);
  }
  return out;
}

// every game of the event; finished months are read once, the current one again when fresh
export async function eventGames(ev, { fresh = false } = {}) {
  const current = new Date().toISOString().slice(0, 7);
  const lists = await Promise.all(monthsOf(ev).map(async m => {
    const key = `${ev.id}:${m}`;
    if (months.has(key) && !(fresh && m === current)) return months.get(key);
    const d = await get(`/api/chesscom?event=${encodeURIComponent(ev.id)}&month=${m}`);
    months.set(key, d.games || []);
    return d.games || [];
  }));
  return lists.flat().sort((a, b) => a.end - b.end);
}

const sum = (list, k) => list.reduce((t, g) => t + g[k], 0);

// games between two players with pauses of under six hours make one match;
// a match always opens with the first part, so stray casual games don't count
export function matchesOf(ev, games, now = Date.now()) {
  const names = new Map(ev.players);
  const first = ev.parts[0][0];
  const pairs = new Map();
  for (const g of games) {
    const k = [g.w, g.b].sort().join('|');
    if (!pairs.has(k)) pairs.set(k, []);
    pairs.get(k).push(g);
  }
  const out = [];
  for (const list of pairs.values()) {
    let run = [];
    const close = () => {
      if (run.length && run[0].tc === first) out.push(makeMatch(ev, run, names, now));
      run = [];
    };
    for (const g of list) {
      if (run.length && g.end - run[run.length - 1].end > MATCH_GAP) close();
      run.push(g);
    }
    close();
  }
  out.sort((a, b) => a.from - b.from);
  // the round is how many matches the pair have already played
  const played = new Map();
  for (const m of out) {
    const n = Math.max(played.get(m.a) || 0, played.get(m.b) || 0);
    m.round = n;
    m.roundName = ev.rounds[n] || `Round ${n + 1}`;
    played.set(m.a, n + 1);
    played.set(m.b, n + 1);
  }
  return out;
}

function makeMatch(ev, run, names, now) {
  const parts = new Map(ev.parts.map(p => [p[0], p]));
  const a = run[0].w, b = run[0].b;
  const games = run.map((g, i) => {
    const sa = g.res === '1-0' ? (g.w === a ? 1 : 0) : g.res === '0-1' ? (g.b === a ? 1 : 0) : 0.5;
    return { ...g, n: i + 1, part: parts.get(g.tc)?.[1] || 'Overtime', sa, sb: 1 - sa };
  });
  const order = [...ev.parts.map(p => p[1]), 'Overtime'];
  const split = order.map(part => {
    const gs = games.filter(g => g.part === part);
    return { part, a: sum(gs, 'sa'), b: sum(gs, 'sb'), n: gs.length };
  }).filter(s => s.n);
  const sa = sum(games, 'sa'), sb = sum(games, 'sb');
  const last = games[games.length - 1];
  // once the last part has run its full time and someone leads, the match is over
  const lastPart = ev.parts[ev.parts.length - 1];
  const opener = games.find(g => g.tc === lastPart[0]);
  const ranOut = opener && last.end - (opener.start || opener.end) >= lastPart[2] * 60000 && sa !== sb;
  const live = now - last.end < LIVE_GAP && !ranOut;
  return {
    a, b, nameA: names.get(a) || a, nameB: names.get(b) || b, games, split, sa, sb,
    from: run[0].start || run[0].end, to: last.end, live,
    winner: live || sa === sb ? null : sa > sb ? a : b,
  };
}

const liveMatch = matches => matches.filter(m => m.live).sort((x, y) => y.to - x.to)[0] || null;

// the public game lists can run half an hour behind, so the official stream says who is playing:
// its title names both players while a match is on
const plain = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export async function liveOf(ev, matches) {
  const now = await streamNow(await streamFor(ev.name));
  const title = plain(now?.title);
  if (title && /speed chess/.test(title)) {
    const on = ev.players.filter(([, name]) => new RegExp(`\\b${plain(short(name))}\\b`).test(title)).map(p => p[0]);
    if (on.length === 2) {
      const pair = m => [m.a, m.b].sort().join() === [...on].sort().join();
      // when the stream can't be checked, its newest video only counts with a game in the last 90 minutes
      const recent = now.live ? 6 * 3600000 : 90 * 60000;
      const m = [...matches].reverse().find(x => pair(x) && Date.now() - x.to < recent);
      if (m) { m.live = true; return m; }
      if (!now.live) return liveMatch(matches);
      // the match has started but no game is in the lists yet
      const names = new Map(ev.players);
      const round = Math.max(...on.map(u => matches.filter(x => x.a === u || x.b === u).length));
      return {
        a: on[0], b: on[1], nameA: names.get(on[0]), nameB: names.get(on[1]), games: [], split: [], sa: 0, sb: 0,
        from: Date.now(), to: Date.now(), live: true, winner: null, round, roundName: ev.rounds[round] || `Round ${round + 1}`, fresh: true,
      };
    }
  }
  return liveMatch(matches);
}

export const scoreLine = (x, y) => `${pts(x)}–${pts(y)}`;

export const monthOf = g => new Date(g.end).toISOString().slice(0, 7);

export const gameUrl = (ev, g) =>
  `/game?cc=${encodeURIComponent(ev.id)}&g=${g.id}&m=${monthOf(g)}&u=${encodeURIComponent(g.w)}&v=${encodeURIComponent(g.b)}`;

// the match on right now in any online event, if there is one
export async function onlineLive() {
  for (const ev of (await onlineEvents()).filter(e => showing(e))) {
    try {
      const m = await liveOf(ev, matchesOf(ev, await eventGames(ev, { fresh: true })));
      if (m) return { ev, m };
    } catch { /* the next event, or none */ }
  }
  return null;
}

export const eventHref = ev => `/events?cc=${encodeURIComponent(ev.id)}`;

// the game's moves, with our own names in the headers
export async function gamePgn(ev, id, month, users) {
  const q = new URLSearchParams({ event: ev.id, month, game: id });
  for (const u of users.filter(Boolean)) q.append('user', u);
  return (await get(`/api/chesscom?${q}`)).pgn;
}
