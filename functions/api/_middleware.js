// every answer from our own server passes through here: only our own pages may ask,
// the site's security headers go on (site/_headers doesn't reach functions), and a crash says nothing about why
const HEADERS = {
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Robots-Tag': 'noindex',
};
const LONGEST = 300;

export async function onRequest({ request, next }) {
  // browsers say where a request comes from; other sites get turned away before any work is done
  const from = request.headers.get('Sec-Fetch-Site');
  if (from && from !== 'same-origin' && from !== 'none') return guarded(refuse('not allowed', 403));
  if (request.method !== 'GET') return guarded(refuse('not allowed', 405));
  if (new URL(request.url).search.length > LONGEST) return guarded(refuse('unknown', 404));
  try {
    return guarded(await next());
  } catch {
    return guarded(refuse('unavailable', 503));
  }
}

function refuse(error, status) {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function guarded(res) {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(HEADERS)) out.headers.set(k, v);
  return out;
}
