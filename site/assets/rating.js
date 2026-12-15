// FIDE rating maths shared by the live pages: expected score and K
export const TCS = ['standard', 'rapid', 'blitz'];

// the 400-point rule, except in standard for players rated 2650 and up
export function expected(mine, theirs, tc = 'standard') {
  let diff = theirs - mine;
  if (!(tc === 'standard' && mine >= 2650)) diff = Math.max(-400, Math.min(400, diff));
  return 1 / (1 + Math.pow(10, diff / 400));
}

// K: 40 for juniors under 2300 in standard (until the end of the year they turn 18), 10 from 2400, 20 otherwise.
// New players (under 30 rated games) also get 40, which no public data here shows.
export function ruleK(rating, born = null, tc = 'standard', year = new Date().getFullYear()) {
  if (tc === 'standard' && born && year - born <= 18 && rating < 2300) return 40;
  return rating >= 2400 ? 10 : 20;
}

// birth years from our own player file, fetched once
let birthsP = null;
export function births() {
  birthsP ??= fetch('/data/players.json')
    .then(r => (r.ok ? r.json() : { players: [] }))
    .then(d => new Map((d.players || []).filter(p => p.born).map(p => [String(p.id), p.born])))
    .catch(() => new Map());
  return birthsP;
}

export const RESULT = { '1-0': [1, 0], '0-1': [0, 1], '½-½': [0.5, 0.5], '1/2-1/2': [0.5, 0.5] };

// one player's games in an event, in round order: [{ round, opp, score, d }] with d = score - expected
export function playerGames(rounds, tc) {
  const by = new Map();
  rounds.forEach((r, ri) => {
    for (const g of r.games || []) {
      if (!g.players || g.players.length !== 2) continue;
      const res = RESULT[g.status] || null;
      g.players.forEach((p, i) => {
        const o = g.players[1 - i];
        const key = String(p.fideId || p.name);
        if (!by.has(key)) by.set(key, { key, name: p.name, title: p.title, fed: p.fed, fideId: p.fideId, rating: p.rating || 0, games: [] });
        const me = by.get(key);
        if (!me.rating && p.rating) me.rating = p.rating;
        const rated = me.rating && o.rating;
        me.games.push({
          round: ri, roundId: r.round.id, gameId: g.id, live: g.status === '*' && !!r.round.ongoing,
          opp: o.name, oppRating: o.rating || 0, score: res ? res[i] : null,
          e: rated ? expected(me.rating, o.rating, tc) : null,
        });
      });
    }
  });
  for (const p of by.values()) for (const g of p.games) g.d = g.score === null || g.e === null ? null : g.score - g.e;
  return by;
}

// fills in k, each game's change and the total
export function settle(p, tc, born) {
  const done = p.games.filter(g => g.d !== null);
  p.k = ruleK(p.rating, born, tc);
  for (const g of p.games) {
    g.change = g.d === null ? null : p.k * g.d;
    g.stakes = g.e === null || g.score !== null ? null : [1, 0.5, 0].map(s => p.k * (s - g.e));
  }
  p.total = done.reduce((s, g) => s + p.k * g.d, 0);
  p.played = done.length;
  return p;
}
