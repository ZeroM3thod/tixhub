// /api/bridge/* — login bridge between tixhub.win and the cPanel deposit
// server (deposit.tixhub.win). Creates a one-time token that the deposit
// server validates through the Cloudflare D1 REST API, so the user arrives
// there logged in with the same account.
import { getSessionUser, json, jsonServerError, type D1Database } from '../../_shared/payment';

interface Env { DB: D1Database; DEPOSIT_SITE_URL?: string }
type PagesFunction<E> = (context: { request: Request; env: E }) => Response | Promise<Response>;

const TOKEN_TTL_MS = 10 * 60 * 1000;

export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
  const url = new URL(request.url);
  const route = url.pathname.replace('/api/bridge', '').replace(/\/$/, '') || '/';

  // ---- POST /api/bridge/deposit-url — create a one-time bridge token ----
  if (request.method === 'POST' && route === '/deposit-url') {
    try {
      const user = await getSessionUser(env.DB, request);
      if (!user) return json({ error: 'Unauthorized' }, 401);

      const token = Array.from(crypto.getRandomValues(new Uint8Array(24)))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      const expiresAt = Date.now() + TOKEN_TTL_MS;
      await env.DB
        .prepare('INSERT INTO bridge_tokens (token, user_id, expires_at) VALUES (?, ?, ?)')
        .bind(token, user.id, expiresAt)
        .run();

      const base = (env.DEPOSIT_SITE_URL || 'https://deposit.tixhub.win').replace(/\/+$/, '');
      return json({ ok: true, url: `${base}/?bridge=${token}`, expiresAt });
    } catch (err) {
      return jsonServerError(err);
    }
  }

  return json({ error: 'Not found' }, 404);
};
