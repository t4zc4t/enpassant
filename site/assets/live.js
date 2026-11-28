// live top games from Lichess broadcasts: boards that move, clocks that tick
(function () {
  const root = document.getElementById('live');
  if (!root) return;
  const API = 'https://lichess.org/api/broadcast';
  const MAX_BOARDS = Number(root.dataset.boards || 6);
  const ROUND_EVERY = 10000;     // a round is one request, every 10s is gentle
  const TOP_EVERY = 120000;      // which events are on changes slowly
  const GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };

  const state = { rounds: [], games: new Map(), fetchedAt: 0, featured: null, upcoming: null };
  const boards = new Map();   // game id -> { el, fen }

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  };

  // "Carlsen, Magnus" -> "Magnus Carlsen"
  const nice = name => {
    const [last, first] = String(name || '?').split(', ');
    return first ? first + ' ' + last : last;
  };

  async function get(url) {
    const r = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }

  // engine-only and computer events aren't what people come for
  const human = b => !/tcec|computer|engine|bot/i.test(b.tour.name);

  async function pickRounds() {
    const top = await get(API + '/top');
    const active = (top.active || []).filter(b => b.round && human(b));
    active.sort((a, b) => (b.tour.tier || 0) - (a.tour.tier || 0));
    const live = active.filter(b => b.round.ongoing);
    // a title match leads even before its game starts, otherwise the biggest live event
    const title = active.find(b => /world chess championship|candidates/i.test(b.tour.name) && (b.round.ongoing || soon(b.round.startsAt)));
    state.featured = title || live[0] || null;
    const rest = live.filter(b => b !== state.featured && (b.tour.tier || 0) >= 3);
    state.rounds = (state.featured ? [state.featured] : []).concat(rest).slice(0, 4);
    state.upcoming = !state.rounds.length ? (top.upcoming || []).filter(human)[0] || null : null;
  }

  const soon = t => t && t - Date.now() < 36 * 3600 * 1000;

  async function pullRounds() {
    const results = await Promise.allSettled(state.rounds.map(b =>
      get(`${API}/${b.tour.slug}/${b.round.slug}/${b.round.id}`)));
    state.games.clear();
    results.forEach((res, i) => {
      if (res.status !== 'fulfilled') return;
      const info = state.rounds[i];
      res.value.games.forEach(g => state.games.set(g.id, { ...g, event: info }));
    });
    state.fetchedAt = Date.now();
  }

  // ---- board ----
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w';
  function parse(fen) {
    const rows = (fen || START).split(' ')[0].split('/');
    const out = [];
    rows.forEach((row, y) => {
      let x = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) { x += Number(ch); continue; }
        out.push({ x, y, piece: ch.toLowerCase(), white: ch === ch.toUpperCase() });
        x++;
      }
    });
    return out;
  }

  const sq = s => s && s.length >= 4 ? [s.charCodeAt(0) - 97, 8 - Number(s[1]), s.charCodeAt(2) - 97, 8 - Number(s[3])] : null;

  function makeBoard() {
    const b = el('div', 'lb');
    const squares = el('div', 'lb-squares');
    for (let i = 0; i < 64; i++) {
      const s = el('span', ((i % 8) + Math.floor(i / 8)) % 2 ? 'dk' : '');
      squares.append(s);
    }
    b.append(squares, el('div', 'lb-pieces'));
    return b;
  }

  function drawBoard(board, fen, last, animate) {
    const pieces = board.querySelector('.lb-pieces');
    const squares = board.querySelectorAll('.lb-squares span');
    squares.forEach(s => s.classList.remove('from', 'to'));
    const mv = sq(last);
    if (mv) {
      squares[mv[1] * 8 + mv[0]].classList.add('from');
      squares[mv[3] * 8 + mv[2]].classList.add('to');
    }
    pieces.replaceChildren(...parse(fen).map(p => {
      const s = el('span', 'pc ' + (p.white ? 'w' : 'b'), GLYPH[p.piece]);
      s.style.setProperty('--x', p.x);
      s.style.setProperty('--y', p.y);
      if (animate && mv && p.x === mv[2] && p.y === mv[3]) {
        // start where it came from, then glide to its new square
        s.style.transform = `translate(${(mv[0] - mv[2]) * 100}%, ${(mv[1] - mv[3]) * 100}%)`;
        requestAnimationFrame(() => requestAnimationFrame(() => {
          s.classList.add('glide');
          s.style.transform = '';
        }));
      }
      return s;
    }));
    if (animate && mv) {
      board.classList.remove('moved');
      void board.offsetWidth;
      board.classList.add('moved');
    }
  }

  // ---- clocks ----
  function remaining(g, side) {
    const p = g.players && g.players[side];
    if (!p || p.clock == null) return null;
    let secs = p.clock / 100;
    const toMove = (g.fen || '').split(' ')[1] === 'b' ? 1 : 0;
    if (g.status === '*' && toMove === side) {
      secs -= (g.thinkTime || 0) + (Date.now() - state.fetchedAt) / 1000;
    }
    return Math.max(0, secs);
  }

  function fmt(secs) {
    if (secs == null) return '';
    const s = Math.floor(secs);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
  }

  function playerRow(g, side, big) {
    const p = (g.players || [])[side] || {};
    const row = el('div', 'lp');
    const who = el('span', 'lp-name');
    if (p.title) who.append(el('span', 'ttl', p.title));
    who.append(nice(p.name));
    const meta = el('span', 'lp-meta mono', big ? [p.fed, p.rating].filter(Boolean).join(' · ') : (p.rating || ''));
    if (!big && p.fed) meta.title = p.fed;
    const clock = el('span', 'lp-clock mono');
    clock.dataset.side = side;
    row.append(who, meta, clock);
    return row;
  }

  function resultFor(g, side) {
    if (!g.status || g.status === '*') return null;
    const [w, b] = g.status.split('-');
    return side === 0 ? w : b;
  }

  function card(g, big) {
    const c = el('article', big ? 'lcard big' : 'lcard');
    c.dataset.id = g.id;
    const head = el('div', 'lcard-head');
    const ev = el('a', 'lcard-event', g.event.tour.name.split(' | ')[0]);
    ev.href = g.event.round.url;
    ev.target = '_blank';
    ev.rel = 'noopener';
    head.append(ev, el('span', 'lcard-round', g.event.round.name));
    const board = makeBoard();
    c.append(head, playerRow(g, 1, big), board, playerRow(g, 0, big));
    return c;
  }

  function updateCard(c, g) {
    const live = g.status === '*';
    c.classList.toggle('is-live', live);
    const top = c.querySelectorAll('.lp');
    [1, 0].forEach((side, i) => {
      const row = top[i];
      const res = resultFor(g, side);
      const clock = row.querySelector('.lp-clock');
      clock.textContent = res || fmt(remaining(g, side));
      clock.classList.toggle('res', !!res);
      const toMove = (g.fen || '').split(' ')[1] === 'b' ? 1 : 0;
      row.classList.toggle('turn', live && g.fen && toMove === side);
    });
    const known = boards.get(g.id);
    if (!known || known.fen !== g.fen) {
      drawBoard(c.querySelector('.lb'), g.fen, g.lastMove, !!known);
      boards.set(g.id, { fen: g.fen });
    }
  }

  // ---- layout ----
  function countdown(t) {
    const s = Math.max(0, Math.floor((t - Date.now()) / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return h ? `${h}h ${m}m` : `${m}m ${s % 60}s`;
  }

  function render() {
    const games = [...state.games.values()];
    const grid = root.querySelector('.live-grid');
    const note = root.querySelector('.live-note');
    const lead = root.querySelector('.live-lead');

    // featured: the top event's games, live ones first
    const featured = state.featured;
    const fGames = featured ? games.filter(g => g.event === featured) : [];
    // bigger events first, and within them the games still being played
    const order = (a, b) => ((b.event.tour.tier || 0) - (a.event.tour.tier || 0)) || ((b.status === '*') - (a.status === '*'));
    fGames.sort(order);
    const others = games.filter(g => g.event !== featured && g.fen).sort(order);

    lead.replaceChildren();
    if (featured) {
      const box = el('div', 'live-feature');
      const info = el('div', 'live-feature-info');
      info.append(el('p', 'label', featured.round.ongoing ? 'Live now' : 'Next up'));
      info.append(el('h3', 'live-feature-title', featured.tour.name.split(' | ')[0]));
      info.append(el('p', 'lede', featured.round.name + (featured.tour.info && featured.tour.info.location ? ' · ' + featured.tour.info.location : '')));
      if (!featured.round.ongoing && featured.round.startsAt) {
        const cd = el('p', 'live-countdown mono');
        cd.dataset.at = featured.round.startsAt;
        cd.textContent = 'Starts in ' + countdown(featured.round.startsAt);
        const when = el('p', 'label', new Date(featured.round.startsAt).toLocaleString(undefined, { weekday: 'long', hour: '2-digit', minute: '2-digit' }) + ' your time');
        info.append(cd, when);
      }
      box.append(info);
      const first = fGames[0];
      if (first) box.append(card(first, true));
      lead.append(box);
      // more games from the same event join the grid
      others.unshift(...fGames.slice(1).filter(g => g.fen));
    }

    const shown = others.slice(0, MAX_BOARDS);
    grid.replaceChildren(...shown.map(g => card(g, false)));
    boards.clear();
    root.querySelectorAll('.lcard').forEach(c => updateCard(c, state.games.get(c.dataset.id)));

    const liveCount = games.filter(g => g.status === '*' && g.fen).length;
    if (!featured && !shown.length) {
      note.textContent = state.upcoming
        ? 'No top games on right now. Next: ' + state.upcoming.tour.name.split(' | ')[0] + '.'
        : 'No top games on right now.';
    } else {
      note.textContent = liveCount ? liveCount + (liveCount === 1 ? ' game' : ' games') + ' in play · moves update every few seconds' : 'Latest results from today\'s top events';
    }
    root.classList.add('ready');
  }

  // only the moving parts change between pulls, so boards don't flicker
  function refresh() {
    let rebuilt = false;
    root.querySelectorAll('.lcard').forEach(c => {
      const g = state.games.get(c.dataset.id);
      if (g) updateCard(c, g); else rebuilt = true;
    });
    if (rebuilt) render();
  }

  function tick() {
    root.querySelectorAll('.lcard.is-live').forEach(c => {
      const g = state.games.get(c.dataset.id);
      if (!g) return;
      c.querySelectorAll('.lp-clock').forEach(clock => {
        if (!clock.classList.contains('res')) clock.textContent = fmt(remaining(g, Number(clock.dataset.side)));
      });
    });
    const cd = root.querySelector('.live-countdown');
    if (cd) cd.textContent = 'Starts in ' + countdown(Number(cd.dataset.at));
  }

  let lastTop = 0;
  async function loop(first) {
    if (document.hidden && !first) return;
    try {
      if (Date.now() - lastTop > TOP_EVERY) {
        await pickRounds();
        lastTop = Date.now();
        await pullRounds();
        render();
      } else {
        await pullRounds();
        refresh();
      }
    } catch (e) {
      if (first) {
        root.querySelector('.live-note').textContent = "Couldn't reach Lichess just now, trying again shortly.";
        root.classList.add('ready');
      }
    }
  }

  loop(true);
  setInterval(loop, ROUND_EVERY);
  setInterval(tick, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loop(); });
})();
