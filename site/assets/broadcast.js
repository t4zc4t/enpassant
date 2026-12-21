// the official video for an event, from YouTube's privacy mode, loaded only when asked for
import { el } from '/assets/board.js';

let list = null;

export async function streamFor(eventName) {
  if (!eventName) return null;
  try {
    if (!list) list = await fetch('/data/streams.json').then(r => r.json());
  } catch (e) { return null; }
  return list.find(s => new RegExp(s.match, 'i').test(eventName)) || null;
}

// what the channel is streaming right now: { video, title }, or nothing
export async function streamNow(stream) {
  if (!stream) return null;
  try {
    const d = await fetch(`/api/stream?channel=${encodeURIComponent(stream.channel)}`).then(r => r.json());
    return d.video ? d : null;
  } catch { return null; }
}

// shows the watch button only when the round is live and the channel really is streaming;
// our own server finds the video, the visitor's browser doesn't touch YouTube until they click.
// With link, the button goes to that page (the game page, which opens the video); with open, the video starts open
export async function watchPanel(host, stream, live = true, { link = null, open = false } = {}) {
  if (!host) return;
  host.hidden = true;
  host.replaceChildren();
  if (!stream || !live) return;
  const now = await streamNow(stream);
  if (!now) return;
  if (open) play(host, stream, now.video);
  else button(host, stream, now.video, link);
}

// the game page address that opens with the video playing
export function watchLink(href) {
  const u = new URL(href, location.href);
  u.searchParams.set('watch', '1');
  return u.pathname + u.search;
}

function awayLink(video) {
  const away = el('a', 'text-link watch-away', 'Open on YouTube');
  away.href = `https://www.youtube.com/watch?v=${encodeURIComponent(video)}`;
  away.target = '_blank';
  away.rel = 'noopener noreferrer';
  return away;
}

function button(host, stream, video, link) {
  const box = el('div', 'watch');
  const start = el(link ? 'a' : 'button', 'btn btn-solid watch-btn');
  if (link) start.href = watchLink(link());
  else {
    start.type = 'button';
    start.addEventListener('click', () => play(host, stream, video));
  }
  start.append(el('span', 'watch-icon'), 'Watch the live broadcast');
  box.append(start, awayLink(video));
  host.replaceChildren(box);
  host.hidden = false;
}

function play(host, stream, video) {
  const frame = el('iframe', 'watch-frame');
  frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(video)}?autoplay=1&rel=0`;
  frame.title = `${stream.name} live broadcast`;
  // the player can play, go full screen and open YouTube in a new tab, but never move or touch this page
  frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox');
  frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  frame.allowFullscreen = true;
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  const wrap = el('div', 'watch-video');
  wrap.append(frame);
  const close = el('button', 'text-link watch-close', 'Close video');
  close.type = 'button';
  close.addEventListener('click', () => button(host, stream, video));
  const bar = el('div', 'watch-bar');
  bar.append(close, awayLink(video));
  host.replaceChildren(wrap, bar);
  host.hidden = false;
}
