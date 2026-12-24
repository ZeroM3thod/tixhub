// /api/pay/* — TixHub gateway deposit API (same logic as the cPanel deposit-app
// server.mjs, storage swapped to D1). Runs on the main website.
import {
  getSessionUser, gatewayConfigStatus, formatAmount, makeOrderNo,
  createGatewayPayin, queryGatewayPayin, applyPayinResult,
  createDepositRow, getDepositRow, getUserBalance, json, jsonServerError,
  MIN_DEPOSIT, MAX_DEPOSIT, DEPOSIT_TIMEOUT_MS, DEPOSIT_TIMEOUT_MESSAGE,
  type PayEnv, type D1Database,
} from '../../_shared/payment';

interface Env extends PayEnv { DB: D1Database }
type PagesFunction<E> = (context: { request: Request; env: E }) => Response | Promise<Response>;

// Outer catch-all: even an unexpected crash (missing D1 migration, gateway
// outage) must answer with JSON so the app never hits a JSON.parse error.
export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
  try {
    return await handlePayRequest(request, env);
  } catch (err) {
    return jsonServerError(err);
  }
};

const handlePayRequest = async (request: Request, env: Env): Promise<Response> => {
  const url = new URL(request.url);
  const route = url.pathname.replace('/api/pay', '').replace(/\/$/, '') || '/';

  // ---- GET /api/pay/config ----
  if (request.method === 'GET' && route === '/config') {
    return json({ ...gatewayConfigStatus(env), min: MIN_DEPOSIT, max: MAX_DEPOSIT });
  }

  // Everything below needs a logged-in user.
  const user = await getSessionUser(env.DB, request);
  if (!user) return json({ error: 'Unauthorized' }, 401);

  // ---- GET /api/pay/me — balance + recent deposits ----
  if (request.method === 'GET' && route === '/me') {
    // Auto-cancel this user's stale pending deposits (older than 15 minutes).
    // A late gateway success callback can still credit them later.
    await env.DB
      .prepare("UPDATE deposits SET status = 'failed', updated_at = ? WHERE user_id = ? AND status = 'pending' AND created_at < ?")
      .bind(Date.now(), user.id, Date.now() - DEPOSIT_TIMEOUT_MS)
      .run();
    const balance = await getUserBalance(env.DB, user.id);
    const deposits = await env.DB
      .prepare('SELECT morderno, method, amount, status, orderno, source, created_at FROM deposits WHERE user_id = ? ORDER BY created_at DESC LIMIT 10')
      .bind(user.id)
      .all();
    return json({ balance, deposits: deposits.results });
  }

  // ---- POST /api/pay/deposit — create a gateway deposit ----
  if (request.method === 'POST' && route === '/deposit') {
    let body: { method?: string; amount?: string | number };
    try { body = await request.json(); } catch { return json({ error: 'Invalid request' }, 400); }
    const method = body.method === 'bKash' || body.method === 'Nagad' ? body.method : '';
    if (!method) return json({ error: 'bKash অথবা Nagad নির্বাচন করুন' }, 400);

    let amount: string;
    try {
      amount = formatAmount(body.amount);
      const num = Number(amount);
      if (num < MIN_DEPOSIT || num > MAX_DEPOSIT || !Number.isInteger(num)) {
        return json({ error: `সর্বনিম্ন ৳${MIN_DEPOSIT}, সর্বোচ্চ ৳${MAX_DEPOSIT} এবং পূর্ণ সংখ্যা হতে হবে` }, 400);
      }
    } catch {
      return json({ error: 'সঠিক ডিপোজিট পরিমাণ দিন' }, 400);
    }

    const morderno = makeOrderNo();
    const redirecturl = `${new URL(request.url).origin}/deposit`;
    await createDepositRow(env.DB, {
      morderno, userId: user.id, method, amount: Number(amount), source: 'web',
    });

    try {
      const clientip = request.headers.get('CF-Connecting-IP') || '0.0.0.0';
      const result = await createGatewayPayin({ morderno, amount, method, clientip, redirecturl }, env);
      if (!result.ok) {
        await applyPayinResult(env.DB, {
          morderno, status: 2, fallbackUserId: user.id, fallbackMethod: method, fallbackAmount: Number(amount), source: 'web',
        });
        return json({ ok: false, error: result.error || 'ডিপোজিট তৈরি করা যায়নি, পরে আবার চেষ্টা করুন' });
      }
      const payurl = typeof result.data?.payurl === 'string' ? result.data.payurl : undefined;
      const orderno = typeof result.data?.orderno === 'string' ? result.data.orderno : undefined;
      await applyPayinResult(env.DB, {
        morderno, orderno, status: 0, payurl,
        fallbackUserId: user.id, fallbackMethod: method, fallbackAmount: Number(amount), source: 'web',
      });
      return json({
        ok: true,
        morderno,
        orderno: orderno ?? null,
        payurl: payurl ?? null,
        qrcode: typeof result.data?.qrcode === 'string' ? result.data.qrcode : null,
        amount: Number(amount),
        method,
      });
    } catch (err) {
      await applyPayinResult(env.DB, {
        morderno, status: 2, fallbackUserId: user.id, fallbackMethod: method, fallbackAmount: Number(amount), source: 'web',
      });
      return json({ ok: false, error: err instanceof Error ? err.message : 'ডিপোজিট তৈরি করা যায়নি' });
    }
  }

  // ---- POST /api/pay/transactions/<morderno>/refresh — poll gateway status ----
  const refreshMatch = route.match(/^\/transactions\/([A-Za-z0-9_-]{6,64})\/refresh$/);
  if (request.method === 'POST' && refreshMatch) {
    const morderno = refreshMatch[1];
    const row = await getDepositRow(env.DB, morderno);
    if (!row || row.user_id !== user.id) return json({ error: 'Transaction not found' }, 404);
    // 15-minute time limit: pending deposits older than this auto-cancel.
    const timedOut = Date.now() - row.created_at > DEPOSIT_TIMEOUT_MS;
    try {
      const result = await queryGatewayPayin({ orderno: row.orderno ?? undefined, morderno }, env);
      const gwStatus = result.ok && result.data ? Number(result.data.status) : null;
      // Gateway confirmed success — always credit, even after the 15-minute limit.
      if (result.ok && result.data && gwStatus === 1) {
        const applied = await applyPayinResult(env.DB, {
          morderno,
          orderno: typeof result.data.orderno === 'string' ? result.data.orderno : undefined,
          status: 1,
          amount: result.data.amount as string | number | undefined,
          fallbackUserId: user.id,
          source: 'web',
        });
        return json({ ok: true, credited: applied.credited, duplicate: applied.duplicate, status: 1, balance: applied.balance });
      }
      // Still pending/unconfirmed AND older than 15 minutes → auto-cancel.
      if (timedOut) {
        await applyPayinResult(env.DB, {
          morderno, status: 2,
          orderno: result.ok && result.data && typeof result.data.orderno === 'string' ? result.data.orderno : undefined,
          fallbackUserId: user.id, source: 'web',
        });
        return json({ ok: true, credited: false, status: 2, timedOut: true, error: DEPOSIT_TIMEOUT_MESSAGE, balance: await getUserBalance(env.DB, user.id) });
      }
      if (!result.ok || !result.data) {
        return json({ ok: false, error: result.error || 'গেটওয়ে স্ট্যাটাস আনা যায়নি', status: row.status, balance: await getUserBalance(env.DB, user.id) });
      }
      const applied = await applyPayinResult(env.DB, {
        morderno,
        orderno: typeof result.data.orderno === 'string' ? result.data.orderno : undefined,
        status: Number(result.data.status),
        amount: result.data.amount as string | number | undefined,
        fallbackUserId: user.id,
        source: 'web',
      });
      return json({ ok: true, credited: applied.credited, duplicate: applied.duplicate, status: Number(result.data.status), balance: applied.balance });
    } catch (err) {
      return json({ ok: false, error: err instanceof Error ? err.message : 'স্ট্যাটাস রিফ্রেশ করা যায়নি', status: row.status, balance: await getUserBalance(env.DB, user.id) });
    }
  }

  return json({ error: 'Not found' }, 404);
};
