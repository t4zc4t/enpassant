// FIDE rating maths shared by the live pages: expected score, K, and reading each player's real K off Lichess
export const TCS = ['standard', 'rapid', 'blitz'];

// the 400-point rule, except in standard for players rated 2650 and up
export function expected(mine, theirs, tc = 'standard') {
  let diff = theirs - mine;
  if (!(tc === 'standard' && mine >= 2650)) diff = Math.max(-400, Math.min(400, diff));
  return 1 / (1 + Math.pow(10, diff / 400));
}

// what the rating tells us: 10 from 2400 up, 20 below (juniors and new players are 40, which needs the K read below)
export const ruleK = rating => (rating >= 2400 ? 10 : 20);

// Lichess works out each broadcast player's total with their real FIDE K and rounds every game;
// try 10, 20 and 40 on the same games and keep the one that lands on Lichess's total
export function readK(rating, deltas, lichessTotal) {
  if (lichessTotal == null || !deltas.length) return null;
  const fits = [10, 20, 40].map(k => [k, Math.abs(deltas.reduce((s, d) => s + Math.round(k * d), 0) - lichessTotal)]);
  const best = Math.min(...fits.map(f => f[1]));
  const hits = fits.filter(f => f[1] === best);
  if (best > Math.max(1, deltas.length / 3) || hits.length !== 1) return null;
  return hits[0][0];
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

// fills in k (read or from the rule), each game's change and the total
export function settle(p, lichessTotal) {
  const done = p.games.filter(g => g.d !== null);
  const read = readK(p.rating, done.map(g => g.d), lichessTotal);
  p.k = read || ruleK(p.rating);
  p.kRead = !!read;
  for (const g of p.games) {
    g.change = g.d === null ? null : p.k * g.d;
    g.stakes = g.e === null || g.score !== null ? null : [1, 0.5, 0].map(s => p.k * (s - g.e));
  }
  p.total = done.reduce((s, g) => s + p.k * g.d, 0);
  p.played = done.length;
  return p;
}
