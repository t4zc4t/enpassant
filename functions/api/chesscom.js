// games of the online events in chesscom.json, read from Chess.com's public API.
// One month at a time, or one game's moves. Nothing is kept beyond a short cache.
const API = 'https://api.chess.com/pub/player';
const UA = 'EnPassant (en-passant.pages.dev)';
const LIVE_SECONDS = 30;
const PAST_SECONDS = 6 * 3600;
const GOOD_SECONDS = 86400;
const PATIENCE = 8000;   // ms to wait for one answer

export async function onRequestGet({ request, env, waitUntil }) {
  const url = new URL(request.url);
  const q = url.searchParams;
  const events = await env.ASSETS.fetch(new URL('/data/chesscom.json', url)).then(r => r.json()).then(d => d.events).catch(() => []);
  const ev = events.find(e => e.id === q.get('event'));
  const month = q.get('month') || '';
  if (!ev || !monthsOf(ev, Date.now()).includes(month)) return reply({ error: 'unknown' }, 404, 60);
  const current = month === new Date().toISOString().slice(0, 7);

  if (q.has('game')) {
    const gid = q.get('game');
    // both players: one archive can be a few minutes behind the other
    const users = q.getAll('user').map(u => u.toLowerCase()).slice(0, 2);
    if (!/^\d{6,15}$/.test(gid) || !users.length || !users.every(u => ev.players.some(p => p[0] === u))) return reply({ error: 'unknown' }, 404, 60);
    // a finished game never changes, and one that isn't there is only looked for again after a short wait
    const gameKey = new Request(`${url.origin}/api/chesscom?event=${ev.id}&month=${month}&game=${gid}&user=${users.join()}`);
    const had = await caches.default.match(gameKey);
    if (had) return had;
    let g = null;
    for (const user of users) {
      const list = await archive(user, month, current);
      g = list && list.find(x => idOf(x) === gid && belongs(x, ev));
      if (g) break;
    }
    const res = g?.pgn ? reply({ pgn: tidyPgn(g.pgn, ev) }, 200, PAST_SECONDS) : reply({ error: 'missing' }, 404, LIVE_SECONDS);
    waitUntil(caches.default.put(gameKey, res.clone()));
    return res;
  }

  const cache = caches.default;
  const key = new Request(`${url.origin}/api/chesscom?event=${ev.id}&month=${month}`);
  const goodKey = new Request(`${key.url}&good=1`);
  const hit = await cache.match(key);
  if (hit) return hit;

  // one player at a time, the way the API asks to be used
  const seen = new Map();
  let partial = false;
  for (const [user] of ev.players) {
    const list = await archive(user, month, current);
    if (!list) { partial = true; continue; }
    for (const g of list) {
      const w = g.white.username.toLowerCase(), b = g.black.username.toLowerCase();
      if (!belongs(g, ev)) continue;
      seen.set(idOf(g), {
        id: idOf(g), w, b, tc: g.time_control,
        res: g.white.result === 'win' ? '1-0' : g.black.result === 'win' ? '0-1' : '1/2-1/2',
        start: startOf(g.pgn), end: g.end_time * 1000,
      });
    }
  }
  const games = [...seen.values()].sort((a, b) => a.end - b.end);

  // a failed read never replaces a full one: fall back to the last complete answer
  if (partial) {
    const good = await cache.match(goodKey);
    const res = good ? reply(await good.json(), 200, LIVE_SECONDS) : reply({ games, partial: true }, 200, LIVE_SECONDS);
    waitUntil(cache.put(key, res.clone()));
    return res;
  }
  const res = reply({ games }, 200, current ? LIVE_SECONDS : PAST_SECONDS);
  waitUntil(cache.put(key, res.clone()));
  waitUntil(cache.put(goodKey, reply({ games }, 200, GOOD_SECONDS)));
  return res;
}

// a plain game between two of the event's players while it was on
function belongs(g, ev) {
  const inIt = side => ev.players.some(p => p[0] === side.username.toLowerCase());
  const end = g.end_time * 1000;
  return inIt(g.white) && inIt(g.black) && g.rules === 'chess' && !g.tournament && !g.match &&
    end >= Date.parse(ev.start) && end <= Date.parse(ev.end) + 86400000;
}

// months the event has run in so far, as YYYY-MM
export function monthsOf(ev, now) {
  const out = [];
  const end = Math.min(Date.parse(ev.end), now);
  const d = new Date(ev.start.slice(0, 7) + '-01T00:00:00Z');
  while (d.getTime() <= end) {
    out.push(d.toISOString().slice(0, 7));
    d.setUTCMonth(d.getUTCMonth() + 1);
  }
  return out;
}

async function archive(user, month, current) {
  const [y, m] = month.split('-');
  try {
    const r = await fetch(`${API}/${user}/games/${y}/${m}`, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(PATIENCE),
      cf: { cacheTtl: current ? 20 : PAST_SECONDS, cacheEverything: true },
    });
    if (!r.ok) return r.status === 404 ? [] : null;
    return (await r.json()).games || [];
  } catch {
    return null;
  }
}

const idOf = g => String(g.url || '').split('/').pop();

function startOf(pgn) {
  const d = /\[UTCDate "([\d.]+)"\]/.exec(pgn || ''), t = /\[UTCTime "([\d:]+)"\]/.exec(pgn || '');
  return d && t ? Date.parse(`${d[1].replace(/\./g, '-')}T${t[1]}Z`) || null : null;
}

// our own names and the event's, no account names or site ratings
export function tidyPgn(pgn, ev) {
  const names = new Map(ev.players);
  const tag = k => (new RegExp(`\\[${k} "([^"]*)"\\]`).exec(pgn) || [])[1] || '';
  const moves = pgn.slice(pgn.search(/\n\s*\n/)).trim();
  // opening names come without apostrophes in the link, so the common ones get theirs back
  const opening = tag('ECOUrl').split('/').pop().replace(/-/g, ' ').replace(/\s+\d.*$/, '')
    .replace(/\b(King|Queen|Bishop|Alekhine|Philidor|Petrov|Owen|Bird|Larsen)s\b/g, "$1's");
  const head = [
    ['Event', ev.name],
    ['Date', tag('UTCDate') || tag('Date')],
    ['White', names.get(tag('White').toLowerCase()) || tag('White')],
    ['Black', names.get(tag('Black').toLowerCase()) || tag('Black')],
    ['Result', tag('Result')],
    ['TimeControl', tag('TimeControl')],
    ['ECO', tag('ECO')],
    ['Opening', opening],
  ].filter(([, v]) => v);
  return head.map(([k, v]) => `[${k} "${v.replace(/[\r\n\\]+/g, ' ').replace(/"/g, "'")}"]`).join('\n') + '\n\n' + moves + '\n';
}

function reply(body, status, seconds) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${seconds}` },
  });
}
