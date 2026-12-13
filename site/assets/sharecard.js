// a picture of the position on screen, to download or send with the link
import { START, el, nice, short } from '/assets/board.js';

const W = 1200, H = 630;
const INK = '#0B0909', PANEL = '#141010', BONE = '#EDE6DA', SOFT = '#B9AD98',
  DIM = '#8F8574', RED = '#C8283C', PINK = '#E8475B', SAND = '#C8A97E', LIGHT = '#D8CBB4', DARK = '#8E3B36';
const SERIF = '"Shippori Mincho B1", serif';
const SANS = '"Zen Kaku Gothic New", sans-serif';
const MONO = '"JetBrains Mono", monospace';

const pieces = {};
function piece(code) {
  if (!pieces[code]) {
    pieces[code] = new Promise((ok, bad) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = bad;
      img.src = `/assets/pieces/${code}.svg`;
    });
  }
  return pieces[code];
}

function fit(ctx, text, font, size, width, smallest = 16) {
  while (size > smallest) {
    ctx.font = font.replace('SIZE', size);
    if (ctx.measureText(text).width <= width) return text;
    size--;
  }
  ctx.font = font.replace('SIZE', smallest);
  while (ctx.measureText(text).width > width && text.length > 4) text = text.slice(0, -2).trimEnd() + '…';
  return text;
}

async function board(ctx, fen, x, y, size, last) {
  const sq = size / 8;
  const rows = fen.split(' ')[0].split('/');
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    ctx.fillStyle = (r + f) % 2 ? DARK : LIGHT;
    ctx.fillRect(x + f * sq, y + r * sq, sq, sq);
  }
  if (last) {
    ctx.fillStyle = 'rgba(232, 71, 91, .45)';
    for (const s of [last.from, last.to]) {
      const f = s.charCodeAt(0) - 97, r = 8 - Number(s[1]);
      ctx.fillRect(x + f * sq, y + r * sq, sq, sq);
    }
  }
  const jobs = [];
  rows.forEach((row, r) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) { f += Number(ch); continue; }
      const code = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase();
      const at = [x + f * sq, y + r * sq];
      jobs.push(piece(code).then(img => ctx.drawImage(img, at[0] + sq * 0.06, at[1] + sq * 0.06, sq * 0.88, sq * 0.88)));
      f++;
    }
  });
  await Promise.all(jobs);
}

// what the card says, from the game and the move on screen
export function cardText(game, index, live) {
  const h = game.headers;
  const steps = game.steps;
  const step = index > 0 ? steps[index - 1] : null;
  const end = index >= steps.length;
  const moveNo = step ? `${Math.ceil(index / 2)}.${step.move.color === 'b' ? '..' : ''} ${step.move.san}` : 'Start';
  let result = '';
  if (live) result = end ? 'Live now' : `Move ${Math.ceil(index / 2)}, live game`;
  else if (end && h.Result && h.Result !== '*') {
    result = h.Result === '1-0' ? `${short(h.White)} won` : h.Result === '0-1' ? `${short(h.Black)} won` : 'Drawn';
  }
  return {
    event: [h.BroadcastName || h.Event, h.Round ? `round ${h.Round.split('.')[0]}` : ''].filter(Boolean).join(' · '),
    white: { name: h.White, title: h.WhiteTitle, elo: h.WhiteElo },
    black: { name: h.Black, title: h.BlackTitle, elo: h.BlackElo },
    move: moveNo,
    result,
    fen: step ? step.fen : START,
    last: step ? { from: step.move.from, to: step.move.to } : null,
  };
}

export async function drawCard(t) {
  await Promise.all([`800 40px ${SERIF}`, `700 20px ${SANS}`, `600 20px ${MONO}`].map(f => document.fonts.load(f).catch(() => null)));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, W, H);
  // paper grain and a low moon behind the board
  ctx.strokeStyle = 'rgba(255,255,255,.018)';
  ctx.lineWidth = 2;
  for (let i = -H; i < W; i += 7) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + H, H); ctx.stroke(); }
  const glow = ctx.createRadialGradient(900, 300, 20, 900, 300, 420);
  glow.addColorStop(0, 'rgba(200,40,60,.32)');
  glow.addColorStop(1, 'rgba(200,40,60,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(480, 0, 720, H);

  const size = 510, bx = 640, by = 60;
  ctx.fillStyle = PANEL;
  ctx.fillRect(bx - 10, by - 10, size + 20, size + 20);
  await board(ctx, t.fen, bx, by, size, t.last);

  // left side
  const L = 64, maxW = 520;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = BONE;
  ctx.font = `800 26px ${SERIF}`;
  ctx.fillText('EN PASSANT', L, 86);
  ctx.fillStyle = PINK;
  ctx.fillText(fit(ctx, t.event, `700 SIZEpx ${SANS}`, 20, maxW, 14), L, 140);

  const rows = [[t.white, 'White'], [t.black, 'Black']];
  rows.forEach(([p, side], i) => {
    const y = 220 + i * 92;
    ctx.fillStyle = i ? '#1C1716' : '#211B19';
    ctx.fillRect(L, y - 52, maxW, 76);
    ctx.fillStyle = i ? PINK : BONE;
    ctx.fillRect(L, y - 52, 4, 76);
    ctx.fillStyle = SAND;
    ctx.font = `600 16px ${MONO}`;
    ctx.fillText(`${side.toUpperCase()}${p.title ? ' · ' + p.title : ''}`, L + 22, y - 22);
    ctx.fillStyle = BONE;
    const name = fit(ctx, nice(p.name), `800 SIZEpx ${SERIF}`, 32, maxW - 140, 20);
    ctx.fillText(name, L + 22, y + 14);
    if (p.elo) {
      ctx.font = `600 24px ${MONO}`;
      ctx.fillStyle = SOFT;
      const w = ctx.measureText(p.elo).width;
      ctx.fillText(p.elo, L + maxW - 22 - w, y + 12);
    }
  });

  ctx.fillStyle = BONE;
  ctx.font = `600 40px ${MONO}`;
  ctx.fillText(t.move, L, 470);

  if (t.result) {
    ctx.fillStyle = PINK;
    ctx.fillText(fit(ctx, t.result, `800 SIZEpx ${SERIF}`, 34, maxW, 20), L, 522);
  }
  ctx.fillStyle = RED;
  ctx.fillRect(L, 540, 220, 3);
  ctx.fillStyle = DIM;
  ctx.font = `600 18px ${MONO}`;
  ctx.fillText('en-passant.pages.dev', L, 584);
  return c;
}

// the share button and its little panel on the game page
export function shareButton(host, getState) {
  const btn = el('button', 'btn btn-quiet share-btn', 'Share');
  btn.type = 'button';
  const panel = el('div', 'share-panel panel');
  panel.hidden = true;
  host.append(btn, panel);
  let url = null;
  btn.addEventListener('click', async () => {
    if (!panel.hidden) { panel.hidden = true; return; }
    btn.disabled = true;
    const { game, index, live, link } = getState();
    const t = cardText(game, index, live);
    const canvas = await drawCard(t);
    btn.disabled = false;
    const blob = await new Promise(ok => canvas.toBlob(ok, 'image/png'));
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(blob);
    const file = `${short(t.white.name)}-${short(t.black.name)}-${t.move.replace(/[^\w]+/g, '')}.png`.toLowerCase();
    const img = el('img', 'share-img');
    img.src = url;
    img.alt = `${short(t.white.name)} vs ${short(t.black.name)}, ${t.move}`;
    const save = el('a', 'btn btn-solid', 'Download');
    save.href = url;
    save.download = file;
    const copy = el('button', 'btn btn-quiet', 'Copy link');
    copy.type = 'button';
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(link); copy.textContent = 'Copied'; } catch { copy.textContent = 'Copy failed'; }
    });
    const row = el('div', 'share-row');
    row.append(save, copy);
    const f = new File([blob], file, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) {
      const send = el('button', 'btn btn-quiet', 'Send');
      send.type = 'button';
      send.addEventListener('click', () => navigator.share({ files: [f], url: link, title: img.alt }).catch(() => null));
      row.append(send);
    }
    panel.replaceChildren(img, row);
    panel.hidden = false;
  });
}
