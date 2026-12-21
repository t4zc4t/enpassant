// finds the video a channel is streaming right now, so the page can embed that video
// (YouTube's "live_stream?channel=" embed no longer plays). Only channels in streams.json.
const CACHE_SECONDS = 60;
const KEEP_SECONDS = 15 * 60;
const PATIENCE = 8000;   // ms to wait for one answer

export async function onRequestGet({ request, env, waitUntil }) {
  const url = new URL(request.url);
  const channel = url.searchParams.get('channel') || '';
  const known = await env.ASSETS.fetch(new URL('/data/streams.json', url)).then(r => r.json()).catch(() => []);
  if (!known.some(s => s.channel === channel)) return reply({ video: null }, 404);

  const cache = caches.default;
  const key = new Request(`${url.origin}/api/stream?channel=${channel}`);
  const goodKey = new Request(`${key.url}&good=1`);
  const hit = await cache.match(key);
  if (hit) return hit;

  let video = null, title = null, answered = false;
  for (let i = 0; i < 2 && !answered; i++) {
    try {
      const page = await fetch(`https://www.youtube.com/channel/${channel}/live`, {
        headers: { 'Accept-Language': 'en', Cookie: 'SOCS=CAI' },
        signal: AbortSignal.timeout(PATIENCE),
      }).then(r => r.text());
      // a consent or check page isn't an answer either way, so it gets one more try
      answered = page.includes('ytInitialData');
      video = videoFrom(page);
      if (video) title = titleFrom(page);
    } catch { /* tried again, then the last answer stands in */ }
  }

  // no real answer: the last live video found in the past few minutes stands in,
  // or else the channel's newest video from the last few hours, not known to be live
  if (!answered) {
    const good = await cache.match(goodKey);
    if (good) return reply(await good.json(), 200, 20);
    const latest = await newest(channel);
    const res = reply({ video: latest?.video || null, title: latest?.title || null, live: null }, 200, 30);
    waitUntil(cache.put(key, res.clone()));
    return res;
  }
  const res = reply({ video, title, live: !!video }, 200, video ? CACHE_SECONDS : 20);
  waitUntil(cache.put(key, res.clone()));
  if (video) waitUntil(cache.put(goodKey, reply({ video, title, live: true }, 200, KEEP_SECONDS)));
  return res;
}

// the channel's feed lists its newest videos, a live one included once it's scheduled
async function newest(channel) {
  try {
    const xml = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${channel}`, { signal: AbortSignal.timeout(PATIENCE) }).then(r => r.text());
    const entry = xml.split('<entry>')[1] || '';
    const video = (/<yt:videoId>([\w-]{11})<\/yt:videoId>/.exec(entry) || [])[1];
    const title = (/<title>([^<]{1,200})<\/title>/.exec(entry) || [])[1];
    const when = Date.parse((/<published>([^<]+)<\/published>/.exec(entry) || [])[1] || '');
    if (!video || !(Date.now() - when < 12 * 3600000)) return null;
    return { video, title: title.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"') };
  } catch { return null; }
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

function reply(body, status, seconds = CACHE_SECONDS) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${seconds}` },
  });
}
