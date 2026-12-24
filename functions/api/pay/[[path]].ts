// /api/pay/* — TixHub deposit API (main website side).
//
// The heavy lifting happens on the cPanel deposit server (static IP, gateway
// whitelisted). This API:
//   1. records the deposit request in D1,
//   2. forwards it to the cPanel server as a signed JSON request,
//   3. returns the payment page URL to the browser,
//   4. polls the cPanel server for status while the user pays,
//   5. receives verified callbacks at /api/callbacks/deposit (credits balance).
import {
  getSessionUser, depositConfigStatus, formatAmount, makeOrderNo, applyPayinResult,
  createDepositRow, getDepositRow, getUserBalance, callDepositServer, json, jsonServerError,
  safeUrl, MIN_DEPOSIT, MAX_DEPOSIT, DEPOSIT_TIMEOUT_MS, DEPOSIT_TIMEOUT_MESSAGE,
  type DepositEnv, type D1Database,
} from '../../_shared/payment';

interface Env extends DepositEnv {}
type PagesFunction<E> = (context: { request: Request; env: E }) => Response | Promise<Response>;

// Outer catch-all: even an unexpected crash (missing D1 migration, deposit
// server outage) must answer with JSON so the app never hits a JSON.parse error.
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

  // ---- GET /api/pay/config — diagnostics ----
  if (request.method === 'GET' && route === '/config') {
    return json({ ...depositConfigStatus(env), min: MIN_DEPOSIT, max: MAX_DEPOSIT });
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

  // ---- POST /api/pay/deposit — create a deposit through the cPanel server ----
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
    const clientip = request.headers.get('CF-Connecting-IP') || '0.0.0.0';
    await createDepositRow(env.DB, {
      morderno, userId: user.id, method, amount: Number(amount), source: 'web',
    });

    // Signed JSON request to the cPanel deposit server — it signs the gateway
    // pay-in with the merchant keys and returns the payment page URL.
    const result = await callDepositServer(env, 'POST', '/api/deposit/create', {
      morderno,
      userId: user.id,
      method,
      amount,
      clientip,
      redirecturl,
    });
    if (!result.ok || !result.data) {
      await applyPayinResult(env.DB, {
        morderno, status: 2, fallbackUserId: user.id, fallbackMethod: method,
        fallbackAmount: Number(amount), source: 'web',
      });
      return json({ ok: false, error: result.error || 'ডিপোজিট তৈরি করা যায়নি, পরে আবার চেষ্টা করুন' });
    }

    const payurl = safeUrl(result.data.payurl);
    const orderno = typeof result.data.orderno === 'string' ? result.data.orderno : undefined;
    await applyPayinResult(env.DB, {
      morderno, orderno, status: 0, payurl,
      fallbackUserId: user.id, fallbackMethod: method, fallbackAmount: Number(amount), source: 'web',
    });
    return json({
      ok: true,
      morderno,
      orderno: orderno ?? null,
      payurl: payurl ?? null,
      qrcode: typeof result.data.qrcode === 'string' ? result.data.qrcode : null,
      amount: Number(amount),
      method,
    });
  }

  // ---- POST /api/pay/transactions/<morderno>/refresh — poll deposit status ----
  const refreshMatch = route.match(/^\/transactions\/([A-Za-z0-9_-]{6,64})\/refresh$/);
  if (request.method === 'POST' && refreshMatch) {
    const morderno = refreshMatch[1];
    const row = await getDepositRow(env.DB, morderno);
    if (!row || row.user_id !== user.id) return json({ error: 'Transaction not found' }, 404);
    // Already final on our side — return immediately (callback may have won the race).
    if (row.status === 'success') {
      return json({ ok: true, credited: true, duplicate: true, status: 1, balance: await getUserBalance(env.DB, user.id) });
    }
    // 15-minute time limit: pending deposits older than this auto-cancel in the UI.
    const timedOut = Date.now() - row.created_at > DEPOSIT_TIMEOUT_MS;

    // Signed JSON status query to the cPanel deposit server. When it reports a
    // gateway success, credit here as well — both paths are idempotent.
    const result = await callDepositServer(env, 'GET', `/api/deposit/status/${encodeURIComponent(morderno)}`);
    const data = result.data || {};
    const serverStatus = Number(data.gatewayStatus);
    if (result.ok && serverStatus === 1) {
      const applied = await applyPayinResult(env.DB, {
        morderno,
        orderno: typeof data.orderno === 'string' ? data.orderno : undefined,
        status: 1,
        amount: (data.amount as string | number | undefined) ?? row.amount,
        fallbackUserId: user.id,
        source: 'web',
      });
      return json({ ok: true, credited: applied.credited, duplicate: applied.duplicate, status: 1, balance: applied.balance });
    }
    if (result.ok && serverStatus === 2) {
      const applied = await applyPayinResult(env.DB, {
        morderno,
        orderno: typeof data.orderno === 'string' ? data.orderno : undefined,
        status: 2,
        fallbackUserId: user.id,
        source: 'web',
      });
      return json({ ok: true, credited: false, status: 2, error: typeof data.message === 'string' && data.message ? data.message : 'পেমেন্ট ব্যর্থ হয়েছে', balance: applied.balance });
    }
    // Still pending on the deposit server.
    if (timedOut) {
      return json({ ok: true, credited: false, status: row.status === 'failed' ? 2 : 0, timedOut: true, error: DEPOSIT_TIMEOUT_MESSAGE, balance: await getUserBalance(env.DB, user.id) });
    }
    if (!result.ok) {
      return json({ ok: false, error: result.error || 'গেটওয়ে স্ট্যাটাস আনা যায়নি', status: row.status === 'success' ? 1 : row.status === 'failed' ? 2 : 0, balance: await getUserBalance(env.DB, user.id) });
    }
    return json({ ok: true, credited: false, duplicate: false, status: 0, balance: await getUserBalance(env.DB, user.id) });
  }

  return json({ error: 'Not found' }, 404);
};
