// /api/callbacks/* — deposit status callback receiver (main website side).
//
// This is THE most important endpoint of the deposit chain. The cPanel
// deposit server calls it (server-to-server, signed JSON) after it receives
// and verifies the payment gateway's own callback:
//
//   user pays -> gateway -> cPanel server (verify gateway signature)
//                          -> POST https://tixhub.win/api/callbacks/deposit  (this file)
//                          -> verify signature -> credit balance exactly once
//
// The cPanel server retries this call until it gets HTTP 200, and the status
// polling endpoint applies the same credit independently, so the balance is
// guaranteed to be updated exactly once no matter which path wins the race.
import {
  verifyDepositSignature, applyPayinResult, findDepositByOrderNo, jsonServerError,
  type DepositEnv,
} from '../../_shared/payment';

interface Env extends DepositEnv {}
type PagesFunction<E> = (context: { request: Request; env: E }) => Response | Promise<Response>;

// Outer catch-all: a crash must still return a non-2xx response (so the
// deposit server retries) with a readable body for the logs.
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

  // ---- POST /api/callbacks/deposit — signed JSON notify from the cPanel server ----
  if (request.method === 'POST' && route === '/deposit') {
    const rawBody = await request.text();

    // Only the cPanel deposit server knows DEPOSIT_API_SECRET.
    if (!env.DEPOSIT_API_SECRET) {
      return new Response('DEPOSIT_API_SECRET is not configured on the main website', { status: 500 });
    }
    const verification = await verifyDepositSignature(request, rawBody, env.DEPOSIT_API_SECRET);
    if (!verification.verified) return new Response(verification.reason || 'invalid signature', { status: 401 });

    let payload: Record<string, unknown>;
    try { payload = JSON.parse(rawBody); } catch { return new Response('bad request', { status: 400 }); }

    if (payload.event !== 'payin.update') return new Response('unknown event', { status: 400 });
    const morderno = typeof payload.morderno === 'string' ? payload.morderno.trim() : '';
    const orderno = typeof payload.orderno === 'string' ? payload.orderno.trim() : '';
    if (!morderno && !orderno) return new Response('missing order reference', { status: 400 });

    const gatewayStatus = Number(payload.status);
    if (!Number.isFinite(gatewayStatus)) return new Response('bad status', { status: 400 });

    // Unknown order (e.g. a deposit row was never created) — acknowledge with
    // 200 so the deposit server stops retrying, but flag it in the response.
    const row = morderno
      ? await applyPayinResult(env.DB, {
          morderno,
          orderno: orderno || undefined,
          status: gatewayStatus,
          amount: payload.amount as string | number | undefined,
          source: 'callback',
        })
      : await (async () => {
          const byOrder = await findDepositByOrderNo(env.DB, orderno);
          if (!byOrder) return { found: false as const, credited: false, duplicate: false };
          return applyPayinResult(env.DB, {
            morderno: byOrder.morderno,
            orderno,
            status: gatewayStatus,
            amount: payload.amount as string | number | undefined,
            source: 'callback',
          });
        })();

    if (!row.found) {
      // Signature valid but unknown order — acknowledge so retries stop.
      return Response.json({ ok: true, note: 'unknown order' });
    }
    return Response.json({
      ok: true,
      credited: row.credited,
      duplicate: row.duplicate,
      balance: typeof row.balance === 'number' ? row.balance : undefined,
    });
  }

  return new Response('not found', { status: 404 });
};
