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

export function watchPanel(host, stream, live = true) {
  if (!host || !stream) return;
  if (!live) {
    // a channel only plays in the page while it's live, so between games it's just a link
    const link = el('a', 'text-link watch-quiet', `${stream.name}'s broadcasts on YouTube`);
    link.href = `https://www.youtube.com/channel/${stream.channel}/live`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    host.replaceChildren(link);
    host.hidden = false;
    return;
  }
  const box = el('div', 'watch');
  const start = el('button', 'btn btn-solid watch-btn');
  start.type = 'button';
  start.append(el('span', 'watch-icon'), `Watch ${stream.name}'s broadcast`);
  const note = el('span', 'watch-note', 'Plays from YouTube');
  const away = el('a', 'text-link watch-away', 'Open on YouTube');
  away.href = `https://www.youtube.com/channel/${stream.channel}/live`;
  away.target = '_blank';
  away.rel = 'noopener noreferrer';
  box.append(start, note, away);
  host.replaceChildren(box);
  host.hidden = false;

  start.addEventListener('click', async () => {
    // nothing from YouTube loads before this click; our own server looks up which video is live
    start.disabled = true;
    let video = null;
    try {
      video = (await fetch(`/api/stream?channel=${encodeURIComponent(stream.channel)}`).then(r => r.json())).video;
    } catch { /* falls through to the link */ }
    if (!video) {
      start.disabled = false;
      note.textContent = 'Not live on YouTube right now';
      return;
    }
    const frame = el('iframe', 'watch-frame');
    frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(video)}?autoplay=1&rel=0`;
    frame.title = `${stream.name} live broadcast`;
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    const wrap = el('div', 'watch-video');
    wrap.append(frame);
    const close = el('button', 'text-link watch-close', 'Close video');
    close.type = 'button';
    close.addEventListener('click', () => watchPanel(host, stream, true));
    away.href = `https://www.youtube.com/watch?v=${encodeURIComponent(video)}`;
    const bar = el('div', 'watch-bar');
    bar.append(close, away);
    host.replaceChildren(wrap, bar);
  });
}
