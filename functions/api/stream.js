// finds the video a channel is streaming right now, so the page can embed that video
// (YouTube's "live_stream?channel=" embed no longer plays). Only channels in streams.json.
const CACHE_SECONDS = 60;

export async function onRequestGet({ request, env, waitUntil }) {
  const url = new URL(request.url);
  const channel = url.searchParams.get('channel') || '';
  const known = await env.ASSETS.fetch(new URL('/data/streams.json', url)).then(r => r.json()).catch(() => []);
  if (!known.some(s => s.channel === channel)) return reply({ video: null }, 404);

  const cache = caches.default;
  const key = new Request(`${url.origin}/api/stream?channel=${channel}`);
  const hit = await cache.match(key);
  if (hit) return hit;

  let video = null, title = null;
  try {
    const page = await fetch(`https://www.youtube.com/channel/${channel}/live`, {
      headers: { 'Accept-Language': 'en', Cookie: 'SOCS=CAI' },
    }).then(r => r.text());
    video = videoFrom(page);
    if (video) title = titleFrom(page);
  } catch { /* leave it empty, the page falls back to a link */ }

  const res = reply({ video, title }, 200);
  waitUntil(cache.put(key, res.clone()));
  return res;
}

export function videoFrom(page) {
  if (!/"isLive":true/.test(page)) return null;
  const m = page.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})"/) ||
    page.match(/"currentVideoEndpoint":\{[^]*?"url":"\/watch\?v=([\w-]{11})/);
  return m ? m[1] : null;
}

// the live video's title, which names who is playing
export function titleFrom(page) {
  const m = page.match(/<meta name="title" content="([^"]{1,200})"/);
  return m ? m[1].replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"') : null;
}

function reply(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${CACHE_SECONDS}` },
  });
}
