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

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  try {
    const upstream = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? request.body : undefined,
      redirect: 'manual',
    });
    // Status and headers (including Set-Cookie) pass through unchanged.
    return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: upstream.headers });
  } catch {
    return json(502, { error: 'API unavailable' });
  }
};
