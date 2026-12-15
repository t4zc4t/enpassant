// the events page: current top events, then standings and win chances for one of them
import { API, el, get, sleep, human, gameLink, nice, untilText } from '/assets/board.js';
import { chips, pts, table, td } from '/assets/data.js';
import { expected as fideExpected, ruleK, readK } from '/assets/rating.js';

const page = document.getElementById('events');
const note = page.querySelector('.data-note');
const body = page.querySelector('.data-out');
const FOLLOW = b => human(b) && ((b.tour.tier || 0) >= 4 || /\bIndia/i.test(b.tour.name));
const RUNS = 8000;

const fmtDay = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const span = d => !d || !d.length ? '' : d.length === 1 || fmtDay(d[0]) === fmtDay(d[1]) ? fmtDay(d[0]) : `${fmtDay(d[0])} – ${fmtDay(d[1])}`;
const TC_NAME = { standard: 'Classical', rapid: 'Rapid', blitz: 'Blitz' };

// ---------- the list of events ----------

function eventCard(b, upcoming) {
  const t = b.tour;
  const a = el('a', 'ev-card');
  a.href = `/events?id=${t.id}`;
  const top = el('div', 'ev-top');
  if (b.round?.ongoing) top.append(el('span', 'tag live', 'Live'));
  else if (upcoming) top.append(el('span', 'tag', 'Soon'));
  if (t.info?.fideTC) top.append(el('span', 'ev-tc', TC_NAME[t.info.fideTC] || t.info.fideTC));
  a.append(top, el('h3', 'ev-name', t.name.split(' | ')[0]));
  const sub = t.name.split(' | ')[1];
  if (sub) a.append(el('p', 'ev-sub', sub));
  const meta = [t.info?.format, t.info?.location, span(t.dates)].filter(Boolean).join(' · ');
  a.append(el('p', 'ev-meta', meta));
  if (b.round?.name) a.append(el('p', 'ev-round', (b.round.ongoing ? 'Now: ' : upcoming ? 'Starts with ' : 'Last: ') + b.round.name));
  return a;
}

async function list() {
  page.classList.add('is-list');
  const top = await get(`${API}/broadcast/top`);
  const active = (top.active || []).filter(FOLLOW);
  const soon = (top.upcoming || []).filter(FOLLOW);
  body.replaceChildren();
  const grid = el('div', 'ev-grid');
  grid.append(...active.map(b => eventCard(b, false)));
  body.append(grid);
  if (soon.length) {
    body.append(el('h2', 'ev-h', 'Coming up'));
    const g2 = el('div', 'ev-grid');
    g2.append(...soon.map(b => eventCard(b, true)));
    body.append(g2);
  }
  note.textContent = active.length ? '' : 'Nothing on right now';
}

// ---------- one event ----------

const RESULT = { '1-0': [1, 0], '0-1': [0, 1], '½-½': [0.5, 0.5], '1/2-1/2': [0.5, 0.5] };

function expected(a, b) { return 1 / (1 + Math.pow(10, Math.max(-400, Math.min(400, b - a)) / 400)); }

// draws get likelier the stronger the players and the slower the game
function drawPrior(avg, tc) {
  const base = Math.min(0.68, Math.max(0.12, 0.1 + (avg - 2000) * 0.0007));
  return base * (tc === 'blitz' ? 0.55 : tc === 'rapid' ? 0.75 : 1);
}

function collect(rounds) {
  const players = new Map();
  const key = p => String(p.fideId || p.name);
  const games = [];
  rounds.forEach((r, ri) => {
    for (const g of r.games || []) {
      if (!g.players || g.players.length !== 2) continue;
      const [w, b] = g.players.map(p => {
        const id = key(p);
        if (!players.has(id)) players.set(id, { id, name: p.name, title: p.title, fed: p.fed, rating: p.rating || 0, fideId: p.fideId });
        return id;
      });
      games.push({ round: ri, w, b, res: RESULT[g.status] || null, roundId: r.round.id, gameId: g.id });
    }
  });
  return { players, games };
}

function standings(players, games, tc, upTo = Infinity, kOf = p => ruleK(p.rating)) {
  const rows = new Map([...players.values()].map(p => [p.id, { ...p, score: 0, played: 0, opp: 0, rated: 0, net: 0, diff: 0, w: 0, d: 0, l: 0 }]));
  for (const g of games) {
    if (!g.res || g.round > upTo) continue;
    const w = rows.get(g.w), b = rows.get(g.b);
    w.score += g.res[0]; b.score += g.res[1];
    w.played++; b.played++;
    for (const [me, them, s] of [[w, b, g.res[0]], [b, w, g.res[1]]]) {
      if (s === 1) me.w++; else if (s === 0) me.l++; else me.d++;
      if (!them.rating) continue;   // unrated opponents count for points only
      me.opp += them.rating;
      me.rated++;
      me.net += s === 1 ? 1 : s === 0 ? -1 : 0;
      if (me.rating) me.diff += kOf(me) * (s - fideExpected(me.rating, them.rating, tc));
    }
  }
  for (const r of rows.values()) {
    r.perf = r.rated ? Math.round(r.opp / r.rated + 400 * r.net / r.rated) : null;
  }
  return [...rows.values()].sort((a, b) => b.score - a.score || (b.perf || 0) - (a.perf || 0) || b.rating - a.rating);
}

// how many rounds the event has in all, as far as we can tell
function totalRounds(t, rounds, n) {
  const f = (t.info?.format || '').toLowerCase();
  const m = f.match(/(\d+)[- ]round/);
  if (m) return +m[1];
  if (/round.?robin/.test(f)) return (/double/.test(f) ? 2 : 1) * (n % 2 ? n : n - 1);
  return rounds.length;
}

// plays out the rest of the event many times; returns each player's share of first place
function simulate({ t, rounds, players, games, tc, upTo }) {
  const f = (t.info?.format || '').toLowerCase();
  const ids = [...players.keys()];
  const n = ids.length;
  const done = games.filter(g => g.res && g.round <= upTo);
  const known = games.filter(g => g.round > upTo || !g.res);   // paired but not finished as of upTo
  const pairedRounds = new Set(games.map(g => g.round));
  const total = totalRounds(t, rounds, n);
  const left = Math.max(0, total - Math.max(...pairedRounds, -1) - 1);
  const robin = /round.?robin/.test(f) || n === 2;
  const swiss = /swiss/.test(f);
  if (!robin && !swiss) return null;

  const rating = Object.fromEntries(ids.map(id => [id, players.get(id).rating || 2000]));
  const decided = done.length;
  const draws = done.filter(g => g.res[0] === 0.5).length;
  const avg = ids.reduce((s, id) => s + rating[id], 0) / n;
  const prior = drawPrior(avg, tc);
  const pDrawBase = (prior * 20 + draws) / (20 + decided);
  const odds = (a, b) => {
    const e = expected(rating[a], rating[b]);
    const d = Math.min(pDrawBase, 2 * Math.min(e, 1 - e));
    return [e - d / 2, d];
  };
  const base = Object.fromEntries(ids.map(id => [id, 0]));
  const met = new Map();
  const pairKey = (a, b) => a < b ? a + '|' + b : b + '|' + a;
  for (const g of done) {
    base[g.w] += g.res[0]; base[g.b] += g.res[1];
    met.set(pairKey(g.w, g.b), (met.get(pairKey(g.w, g.b)) || 0) + 1);
  }
  for (const g of known) met.set(pairKey(g.w, g.b), (met.get(pairKey(g.w, g.b)) || 0) + 1);

  // round robins and matches: every pair still owed a game
  let fixed = known.map(g => [g.w, g.b]);
  if (robin && n > 2) {
    const times = /double/.test(f) ? 2 : 1;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const owed = times - (met.get(pairKey(ids[i], ids[j])) || 0);
      for (let x = 0; x < owed; x++) fixed.push([ids[i], ids[j]]);
    }
  } else if (n === 2) {
    for (let x = 0; x < left; x++) fixed.push([ids[0], ids[1]]);
  }

  const share = Object.fromEntries(ids.map(id => [id, 0]));
  const play = (a, b, s) => {
    const [win, draw] = odds(a, b);
    const r = Math.random();
    if (r < win) s[a] += 1; else if (r < win + draw) { s[a] += 0.5; s[b] += 0.5; } else s[b] += 1;
  };
  for (let run = 0; run < RUNS; run++) {
    const s = { ...base };
    for (const [a, b] of fixed) play(a, b, s);
    if (swiss && !robin) {
      const seen = new Set(met.keys());
      for (let r = 0; r < left; r++) {
        const order = ids.slice().sort((a, b) => s[b] - s[a] || rating[b] - rating[a]);
        const free = new Set(order);
        for (const a of order) {
          if (!free.has(a)) continue;
          free.delete(a);
          let b = null;
          for (const c of free) if (!seen.has(pairKey(a, c))) { b = c; break; }
          if (b === null) b = free.values().next().value ?? null;
          if (b === null) { s[a] += 1; continue; }   // odd one out gets the bye
          free.delete(b);
          seen.add(pairKey(a, b));
          play(a, b, s);
        }
      }
    }
    let best = -1, top = [];
    for (const id of ids) {
      if (s[id] > best) { best = s[id]; top = [id]; } else if (s[id] === best) top.push(id);
    }
    if (n === 2 && top.length === 2) {
      // level match goes to tiebreaks, faster games
      const e = expected(rating[ids[0]], rating[ids[1]]);
      share[Math.random() < e ? ids[0] : ids[1]] += 1;
    } else for (const id of top) share[id] += 1 / top.length;
  }
  for (const id of ids) share[id] /= RUNS;
  return share;
}

// Lichess's player totals use each player's real FIDE K (40 for juniors and new players), so read K back off them
async function realK(id, players, games, tc) {
  let totals = [];
  try { totals = await get(`https://lichess.org/broadcast/${id}/players`); } catch { /* the rating rule will do */ }
  const total = new Map(totals.filter(p => p.fideId).map(p => [String(p.fideId), p.ratingDiffs?.[tc]]));
  const ks = new Map();
  for (const p of players.values()) {
    if (!p.rating || !p.fideId) continue;
    const d = [];
    for (const g of games) {
      if (!g.res || (g.w !== p.id && g.b !== p.id)) continue;
      const them = players.get(g.w === p.id ? g.b : g.w);
      if (them.rating) d.push(g.res[g.w === p.id ? 0 : 1] - fideExpected(p.rating, them.rating, tc));
    }
    const k = readK(p.rating, d, total.get(String(p.fideId)) ?? null);
    if (k) ks.set(p.id, k);
  }
  return p => ks.get(p.id) || ruleK(p.rating);
}

function pct(x) {
  if (x == null) return '';
  if (x >= 0.995 && x < 1) return '>99%';
  if (x > 0 && x < 0.005) return '<1%';
  if (!x) return '–';
  return Math.round(x * 100) + '%';
}

async function one(id) {
  page.classList.add('is-one');
  const full = await get(`${API}/broadcast/${id}`);
  const t = full.tour;
  const tc = t.info?.fideTC || 'standard';
  document.title = `${t.name.split(' | ')[0]} · EnPassant`;
  document.querySelector('.page-title').textContent = t.name.split(' | ')[0];
  const lede = document.querySelector('.lede');
  lede.textContent = [t.name.split(' | ')[1], t.info?.format, TC_NAME[tc], t.info?.location, span(t.dates)].filter(Boolean).join(' · ');

  const now = Date.now();
  const started = full.rounds.filter(r => r.finished || r.ongoing || (r.startsAt && r.startsAt < now));
  const next = full.rounds.find(r => !started.includes(r));
  const want = next ? [...started, next] : started;
  const rounds = [];
  note.textContent = 'Loading…';
  for (const r of want) {
    try { rounds.push(await get(`${API}/broadcast/-/-/${r.id}`)); } catch { /* a missing round just drops out */ }
    await sleep(250);
  }
  const { players, games } = collect(rounds);
  const kOf = await realK(id, players, games, tc);
  const finished = rounds.filter(r => r.round.finished);
  const lastDone = finished.length ? rounds.indexOf(finished[finished.length - 1]) : -1;
  const knockout = /knock|elimin|team|olympiad|league/i.test(t.info?.format || '') || /team/i.test(t.name);

  body.replaceChildren();
  const ongoing = full.rounds.find(r => r.ongoing);
  const status = el('p', 'ev-status');
  if (ongoing) status.append(el('span', 'tag live', 'Live'), document.createTextNode(` ${ongoing.name} is on`));
  else if (next?.startsAt) status.append(document.createTextNode(`${next.name} starts in ${untilText(next.startsAt)}`));
  else if (finished.length === full.rounds.length) status.append(document.createTextNode('Finished'));
  body.append(status);

  if (!players.size) {
    note.textContent = 'No games yet';
  } else if (knockout) {
    note.textContent = '';
  } else {
    const n = players.size;
    // odds only make sense when every board is broadcast
    const complete = finished.every(r => (r.games || []).length >= Math.floor(n / 2));
    const ctx = { t, rounds: full.rounds, players, games, tc };
    // "before" leaves out the latest round that has any result in it
    const latest = Math.max(-1, ...games.filter(g => g.res).map(g => g.round));
    const nowShare = complete && n <= 64 ? simulate({ ...ctx, upTo: Infinity }) : null;
    const before = nowShare && latest > 0 ? simulate({ ...ctx, upTo: latest - 1 }) : null;
    const rows = standings(players, games, tc, Infinity, kOf);
    const head = [['#'], ['Player'], ['Rating', true], ['Points', true], ['Played', true], ['Perf', true], ['Rating ±', true]];
    if (nowShare) head.push(['Win chance', true]);
    let place = 0;
    const trs = rows.map((r, i) => {
      if (i === 0 || r.score !== rows[i - 1].score) place = i + 1;
      const tr = el('tr');
      tr.append(td('pos mono', place));
      const who = el('td', 'who');
      who.append(el('span', 'ttl', r.title || ''));
      if (r.fideId) {
        const a = el('a', 'dlink', nice(r.name));
        a.href = `/players?id=${r.fideId}`;
        who.append(a);
      } else who.append(document.createTextNode(nice(r.name)));
      if (r.fed) who.append(el('span', 'ev-fed mono', r.fed));
      tr.append(who, td('num mono dim', r.rating || '–'), td('num mono pts', pts(r.score)), td('num mono dim', r.played),
        td('num mono dim', r.perf || '–'));
      const d = Math.round(r.diff * 10) / 10;
      tr.append(td('num mono ' + (d > 0 ? 'up' : d < 0 ? 'down' : 'dim'), r.played ? (d > 0 ? '+' : '') + d.toFixed(1) : '–'));
      if (nowShare) {
        const c = el('td', 'num mono odds');
        c.append(el('span', 'odds-n', pct(nowShare[r.id])));
        if (before) {
          const moved = Math.round((nowShare[r.id] - before[r.id]) * 100);
          if (moved) c.append(el('span', moved > 0 ? 'mv mv-up' : 'mv mv-down', (moved > 0 ? '▲' : '▼') + Math.abs(moved)));
        }
        const bar = el('span', 'odds-bar');
        bar.style.setProperty('--w', Math.round(nowShare[r.id] * 100) + '%');
        c.append(bar);
        tr.append(c);
      }
      return tr;
    });
    const SHORT = 40;
    const tbl = table(head, trs.slice(0, SHORT), 'rank ev-table');
    tbl.classList.add('spoil');
    body.append(tbl);
    if (trs.length > SHORT) {
      const more = el('button', 'btn ev-more', `Show all ${trs.length}`);
      more.type = 'button';
      more.addEventListener('click', () => { tbl.querySelector('tbody').append(...trs.slice(SHORT)); more.remove(); });
      body.append(more);
    }
    note.textContent = complete ? '' : 'Partial table, top boards only';
  }

  // rounds with their games
  body.append(el('h2', 'ev-h', 'Rounds'));
  const pick = el('div', 'chips ev-rounds');
  body.append(pick);
  const box = el('div', 'ev-games');
  body.append(box);
  const show = ri => {
    const r = rounds[ri];
    box.replaceChildren(...(r.games || []).map(g => {
      const a = el('a', 'ev-game');
      a.href = gameLink(r.round.id, g.id);
      const [w, b] = g.players || [{}, {}];
      a.append(el('span', 'ev-p', nice(w.name)), el('span', 'ev-res mono' + (g.status === '*' ? '' : ' spoil'), g.status === '*' ? (r.round.ongoing ? 'live' : '–') : g.status),
        el('span', 'ev-p ev-p-b', nice(b.name)));
      return a;
    }));
    if (!(r.games || []).length) box.append(el('p', 'label', 'No pairings yet'));
  };
  if (rounds.length) {
    const current = rounds.findIndex(r => r.round.ongoing);
    const startAt = current >= 0 ? current : Math.max(0, lastDone);
    chips(pick, rounds.map((r, i) => [i, r.round.name]), startAt, show, 'Round');
    show(startAt);
  }
  const back = el('a', 'text-link ev-back', 'All events');
  back.href = '/events';
  body.append(back);
}

const id = new URLSearchParams(location.search).get('id');
(id ? one(id) : list()).catch(() => {
  note.textContent = "Couldn't reach Lichess, try again soon";
});
