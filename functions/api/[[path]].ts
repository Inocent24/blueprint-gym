// Cloudflare Pages Function: proxies /api/* to the Render API so the browser only ever talks to the Pages origin
// (the session cookie stays first-party). Needs env vars API_ORIGIN and PROXY_SECRET.

interface Env {
  API_ORIGIN: string;
  PROXY_SECRET: string;
}

// Minimal local type so @cloudflare/workers-types is not needed.
type PagesFunction<E = unknown> = (context: { request: Request; env: E }) => Response | Promise<Response>;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.API_ORIGIN || !env.PROXY_SECRET) return json(500, { error: 'Proxy not configured' });

  const url = new URL(request.url);
  const target = `${env.API_ORIGIN.replace(/\/+$/, '')}${url.pathname}${url.search}`;

  const headers = new Headers();
  request.headers.forEach((value, key) => {
    const k = key.toLowerCase();
    if (k === 'host' || k.startsWith('cf-') || k.startsWith('x-forwarded-') || k === 'x-proxy-secret') return;
    headers.set(key, value);
  });
  headers.set('X-Proxy-Secret', env.PROXY_SECRET);
  headers.set('X-Forwarded-For', request.headers.get('cf-connecting-ip') ?? '');
  headers.set('X-Forwarded-Proto', 'https');

  // Render's free tier sleeps when idle. While it wakes (~20-25 s) Render's edge answers with an HTML 502/503/504
  // within a second or two, so we retry until the app is up. Our Express API always replies with JSON, so a
  // non-JSON 502/503/504 means "still waking" (the request never reached the app and is safe to resend), while a
  // JSON one came from the app itself and is passed straight through.
  const body = request.method !== 'GET' && request.method !== 'HEAD' ? await request.arrayBuffer() : undefined;
  const deadline = Date.now() + 55_000;
  const waits = [2000, 3000, 5000];
  let last: Response | undefined;

  for (let attempt = 0; ; attempt++) {
    try {
      const upstream = await fetch(target, { method: request.method, headers, body, redirect: 'manual' });
      const coldStart =
        [502, 503, 504].includes(upstream.status) && !(upstream.headers.get('content-type') ?? '').includes('application/json');
      if (!coldStart) {
        // Status and headers (including Set-Cookie) pass through unchanged.
        return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: upstream.headers });
      }
      await last?.body?.cancel();
      last = upstream;
    } catch {
      // network error: retry below
    }
    const wait = waits[Math.min(attempt, waits.length - 1)];
    if (Date.now() + wait >= deadline) break;
    await new Promise((resolve) => setTimeout(resolve, wait));
  }

  return last
    ? new Response(last.body, { status: last.status, statusText: last.statusText, headers: last.headers })
    : json(502, { error: 'API unavailable' });
};
