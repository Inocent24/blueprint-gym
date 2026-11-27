import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';

const SECRET = 'a'.repeat(40);

describe('health + proxy secret', () => {
  it('health is open when no secret is configured', async () => {
    const r = await request(createApp({ proxySecret: undefined })).get('/api/health');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ok: true });
  });

  it('with a secret configured: missing or wrong header is 403, correct passes through', async () => {
    const app = createApp({ proxySecret: SECRET });
    expect((await request(app).get('/api/auth/me')).status).toBe(403);
    expect((await request(app).get('/api/auth/me').set('X-Proxy-Secret', 'short')).status).toBe(403);
    expect((await request(app).get('/api/auth/me').set('X-Proxy-Secret', 'b'.repeat(40))).status).toBe(403);
    const ok = await request(app).get('/api/auth/me').set('X-Proxy-Secret', SECRET);
    expect(ok.status).toBe(401); // got past the secret check, stopped by auth
    expect((await request(app).get('/api/health')).status).toBe(200);
  });
});
