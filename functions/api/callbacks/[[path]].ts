// /api/callbacks/* — payment gateway webhook (pay-in). Verifies the gateway
// signature with the same rules as the cPanel deposit-app and credits the
// user's D1 balance exactly once.
import { verifyPayinCallback, applyPayinResult, jsonServerError, type PayEnv, type D1Database } from '../../_shared/payment';

interface Env extends PayEnv { DB: D1Database }
type PagesFunction<E> = (context: { request: Request; env: E }) => Response | Promise<Response>;

// Outer catch-all: a crash must still return a non-2xx response (so the
// gateway retries) with a readable body for the logs.
export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
  try {
    return await handleCallback(request, env);
  } catch (err) {
    return jsonServerError(err);
  }
};

const handleCallback = async (request: Request, env: Env): Promise<Response> => {
  const url = new URL(request.url);
  const route = url.pathname.replace('/api/callbacks', '').replace(/\/$/, '') || '/';

  if (request.method === 'POST' && route === '/payin') {
    let payload: Record<string, unknown>;
    try { payload = await request.json(); } catch { return new Response('bad request', { status: 400 }); }

    const morderno = typeof payload.morderno === 'string' ? payload.morderno.trim() : '';
    const orderno = typeof payload.orderno === 'string' ? payload.orderno.trim() : '';
    const verification = await verifyPayinCallback(payload, env);
    if (!verification.verified) return new Response(verification.reason || 'invalid signature', { status: 400 });

    const applied = await applyPayinResult(env.DB, {
      morderno: morderno || orderno,
      orderno: orderno || undefined,
      status: Number(payload.status),
      amount: payload.amount as string | number | undefined,
      source: 'callback',
    });
    if (!applied.found) {
      // Signature valid but unknown order — acknowledge so the gateway stops retrying.
      return new Response('success');
    }
    return new Response('success');
  }

  return new Response('not found', { status: 404 });
};
