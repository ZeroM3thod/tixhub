// Shared payment gateway library for TixHub Cloudflare Pages Functions.
// This is the same server logic as the cPanel deposit-app (server.mjs):
// identical signing, endpoints, status codes and idempotent wallet credit —
// only the storage is swapped from a JSON file to the D1 database.

// ---------------------------------------------------------------------------
// Types (minimal D1 / Workers interfaces so no extra dependency is needed)
// ---------------------------------------------------------------------------
export interface D1Result<T> { results: T[]; meta?: { changes?: number } }
export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<unknown>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
}
export interface D1Database { prepare(query: string): D1Statement }

export interface PayEnv {
  PAYMENT_API_BASE_URL?: string;
  PAYMENT_MERCHANT_NO?: string;
  PAYMENT_SIGN_TYPE?: string;
  PAYMENT_SIGNING_KEY?: string;
  PAYMENT_CALLBACK_BASE_URL?: string;
  // Optional: route gateway calls through the cPanel deposit server
  // (set to https://deposit.tixhub.win if the gateway only accepts its static IP)
  PAYMENT_PROXY_BASE_URL?: string;
}

const DEFAULT_API_BASE_URL = 'https://xsapi.aeeapi.com';
export const PAY_CODES: Record<string, string> = { bKash: 'bdt_bkash', Nagad: 'bdt_nagad' };
export const MIN_DEPOSIT = 100;
export const MAX_DEPOSIT = 50000;

// A pending deposit request auto-cancels after 15 minutes. A gateway success
// callback that arrives later is still credited exactly once (money-safe).
export const DEPOSIT_TIMEOUT_MS = 15 * 60 * 1000;
export const DEPOSIT_TIMEOUT_MESSAGE = 'সময় শেষ (১৫ মিনিট) — পেমেন্ট নিশ্চিত হয়নি, ডিপোজিট রিকুয়েস্ট অটো বাতিল হয়েছে।';

export const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

// Turn an unexpected server error (bad DB migration, gateway outage, …) into a
// readable JSON response, so the app never receives a non-JSON error body that
// crashes JSON.parse in the browser. `detail` keeps the raw message for logs.
export const jsonServerError = (err: unknown) => {
  const msg = err instanceof Error ? err.message : String(err);
  const dbNotReady = /no such table|no such column|SQLITE|D1_ERROR/i.test(msg);
  return json(
    {
      ok: false,
      error: dbNotReady
        ? 'সার্ভারের ডাটাবেস এখনো প্রস্তুত নয় (D1 মাইগ্রেশন বাকি আছে), কিছুক্ষণ পরে আবার চেষ্টা করুন'
        : 'সার্ভারে সাময়িক সমস্যা হয়েছে, পরে আবার চেষ্টা করুন',
      detail: msg,
    },
    500,
  );
};

// ---------------------------------------------------------------------------
// MD5 — the gateway signs with MD5, which Web Crypto does not provide,
// so a compact pure-JS implementation is used (UTF-8, lowercase hex).
// ---------------------------------------------------------------------------
const MD5_SHIFT = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];
const MD5_K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296)) as number[];

export function md5(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const origLen = bytes.length;
  const bitLenLo = (origLen << 3) >>> 0;
  const bitLenHi = Math.floor(origLen / 536870912);
  const paddedLen = (((origLen + 8) >>> 6) + 1) << 6;
  const data = new Uint8Array(paddedLen);
  data.set(bytes);
  data[origLen] = 0x80;
  const view = new DataView(data.buffer);
  view.setUint32(paddedLen - 8, bitLenLo, true);
  view.setUint32(paddedLen - 4, bitLenHi, true);

  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  const M = new Int32Array(16);
  for (let chunk = 0; chunk < paddedLen; chunk += 64) {
    for (let i = 0; i < 16; i++) M[i] = view.getInt32(chunk + i * 4, true);
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F: number, g: number;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      F = (F + A + MD5_K[i] + M[g]) | 0;
      A = D; D = C; C = B;
      const n = MD5_SHIFT[i];
      B = (B + ((F << n) | (F >>> (32 - n)))) | 0;
    }
    a0 = (a0 + A) | 0; b0 = (b0 + B) | 0; c0 = (c0 + C) | 0; d0 = (d0 + D) | 0;
  }
  const out = new DataView(new ArrayBuffer(16));
  out.setInt32(0, a0, true); out.setInt32(4, b0, true); out.setInt32(8, c0, true); out.setInt32(12, d0, true);
  return Array.from(new Uint8Array(out.buffer)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ---------------------------------------------------------------------------
// Signing (mirrors server/paymentGateway.ts of the deposit-app)
// ---------------------------------------------------------------------------
const SIGNED_FIELDS = {
  payinCreate: ['merchantno', 'morderno', 'amount', 'paycode', 'timestamp', 'callbackurl', 'clientip'],
  payinCallback: ['merchantno', 'orderno', 'morderno', 'paycode', 'amount', 'fee', 'timestamp', 'status'],
  payinQuery: ['merchantno', 'orderno', 'morderno', 'timestamp'],
};

function readConfig(env: PayEnv) {
  return {
    baseUrl: (env.PAYMENT_API_BASE_URL || DEFAULT_API_BASE_URL).replace(/\/+$/, ''),
    merchantNo: (env.PAYMENT_MERCHANT_NO || '').trim(),
    signType: (env.PAYMENT_SIGN_TYPE || 'MD5').trim().toUpperCase(),
    signingKey: (env.PAYMENT_SIGNING_KEY || '').trim(),
    proxyBase: (env.PAYMENT_PROXY_BASE_URL || '').trim().replace(/\/+$/, ''),
    callbackBase: (env.PAYMENT_CALLBACK_BASE_URL || '').trim().replace(/\/+$/, ''),
  };
}

export function gatewayConfigStatus(env: PayEnv) {
  const c = readConfig(env);
  const missing: string[] = [];
  if (!c.merchantNo) missing.push('PAYMENT_MERCHANT_NO');
  if (c.signType === 'MD5' && !c.signingKey) missing.push('PAYMENT_SIGNING_KEY');
  return { configured: missing.length === 0, missing, signType: c.signType };
}

function buildSigningString(params: Record<string, unknown>, allowed: string[]): string {
  const set = new Set(allowed);
  return Object.keys(params)
    .filter((k) => set.has(k) && params[k] !== undefined && params[k] !== null && String(params[k]) !== '')
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    .map((k) => `${k}=${params[k]}`)
    .join('&');
}

function signString(signingString: string, signType: string, signingKey: string): Promise<string> {
  if (signType === 'MD5') return Promise.resolve(md5(`${signingString}&key=${signingKey}`).toLowerCase());
  if (signType === 'SHA256') {
    return crypto.subtle
      .importKey('raw', new TextEncoder().encode(signingKey), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
      .then((key) => crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signingString)))
      .then((buf) => btoa(String.fromCharCode(...new Uint8Array(buf))));
  }
  return Promise.reject(new Error(`Unsupported PAYMENT_SIGN_TYPE: ${signType} (use MD5 or SHA256)`));
}

export async function verifyPayinCallback(
  payload: Record<string, unknown>,
  env: PayEnv
): Promise<{ verified: boolean; reason?: string }> {
  const c = readConfig(env);
  const received = typeof payload.sign === 'string' ? payload.sign.trim() : '';
  const signingString = buildSigningString(payload, SIGNED_FIELDS.payinCallback);
  if (!received) return { verified: false, reason: 'Missing sign field' };
  if (!c.signingKey) return { verified: false, reason: 'PAYMENT_SIGNING_KEY is not configured' };
  let expected: string;
  try {
    expected = await signString(signingString, c.signType, c.signingKey);
  } catch (err) {
    return { verified: false, reason: err instanceof Error ? err.message : 'Signing failed' };
  }
  const verified =
    c.signType === 'MD5'
      ? expected === received.toLowerCase()
      : expected === received;
  return { verified, reason: verified ? undefined : 'Signature mismatch' };
}

// ---------------------------------------------------------------------------
// Amount helpers
// ---------------------------------------------------------------------------
export function formatAmount(raw: unknown): string {
  const text = String(raw ?? '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) throw new Error('Amount must be a positive number with up to 2 decimal places.');
  const num = Number(text);
  if (!Number.isFinite(num) || num <= 0) throw new Error('Amount must be greater than 0.');
  return text;
}

export function makeOrderNo(): string {
  const ts = Date.now();
  const suffix = Array.from(crypto.getRandomValues(new Uint8Array(3)))
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join('');
  return `DEP${ts}${suffix}`;
}

function safeUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : undefined;
  } catch { return undefined; }
}

// ---------------------------------------------------------------------------
// Gateway calls — direct, or proxied through the cPanel deposit server
// ---------------------------------------------------------------------------
async function callGatewayDirect(
  endpointPath: string,
  payload: Record<string, unknown>,
  signedFields: string[],
  env: PayEnv
): Promise<{ ok: boolean; data?: Record<string, unknown>; error?: string; code?: number; msg?: string }> {
  const c = readConfig(env);
  const signingString = buildSigningString(payload, signedFields);
  const sign = await signString(signingString, c.signType, c.signingKey);
  const res = await fetch(`${c.baseUrl}${endpointPath}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8', Accept: 'application/json' },
    body: JSON.stringify({ ...payload, signType: c.signType, sign }),
    signal: AbortSignal.timeout(15000),
  });
  let parsed: Record<string, unknown> | null = null;
  try { parsed = await res.json() as Record<string, unknown>; } catch { /* non-JSON */ }
  const ok = res.ok && parsed?.code === 200;
  const data = (parsed?.data && typeof parsed.data === 'object' ? parsed.data : undefined) as Record<string, unknown> | undefined;
  return {
    ok,
    data,
    code: typeof parsed?.code === 'number' ? parsed.code : res.status,
    msg: typeof parsed?.msg === 'string' ? parsed.msg : undefined,
    error: ok ? undefined : (typeof parsed?.msg === 'string' && parsed.msg) || `Gateway returned code ${parsed?.code ?? res.status}`,
  };
}

async function callGatewayProxy(
  action: 'payin' | 'query',
  payload: Record<string, unknown>,
  env: PayEnv
): Promise<{ ok: boolean; data?: Record<string, unknown>; error?: string; code?: number; msg?: string }> {
  const c = readConfig(env);
  const url = action === 'payin' ? `${c.proxyBase}/api/payment/payin` : `${c.proxyBase}/api/payment/payin/query`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8', Accept: 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20000),
  });
  let parsed: Record<string, unknown> | null = null;
  try { parsed = await res.json() as Record<string, unknown>; } catch { /* non-JSON */ }
  // The cPanel /api/payment/* endpoints answer with the raw gateway envelope
  // ({code, msg, data}) or an error envelope ({ok:false, error, response}).
  const gw = (parsed?.response && typeof parsed.response === 'object' ? parsed.response : parsed) as Record<string, unknown> | null;
  const ok = res.ok && gw?.code === 200;
  const data = (gw?.data && typeof gw.data === 'object' ? gw.data : undefined) as Record<string, unknown> | undefined;
  return {
    ok,
    data,
    code: typeof gw?.code === 'number' ? gw.code : res.status,
    msg: typeof gw?.msg === 'string' ? gw.msg : undefined,
    error: ok ? undefined
      : (typeof parsed?.error === 'string' && parsed.error)
        || (typeof gw?.msg === 'string' && gw.msg)
        || `Deposit server returned HTTP ${res.status}`,
  };
}

export async function createGatewayPayin(
  input: { morderno: string; amount: string; method: string; clientip: string; redirecturl?: string },
  env: PayEnv
): Promise<{ ok: boolean; data?: Record<string, unknown>; error?: string }> {
  const c = readConfig(env);
  if (!c.merchantNo) return { ok: false, error: 'PAYMENT_MERCHANT_NO is missing on the server.' };
  const paycode = PAY_CODES[input.method];
  if (!paycode) return { ok: false, error: 'Unsupported payment method.' };
  const callbackurl = `${c.callbackBase}/api/callbacks/payin`;
  const payload: Record<string, unknown> = {
    merchantno: c.merchantNo,
    morderno: input.morderno,
    amount: input.amount,
    paycode,
    timestamp: String(Date.now()),
    callbackurl,
    redirecturl: safeUrl(input.redirecturl),
    clientip: input.clientip,
  };
  if (c.proxyBase) {
    // Proxied mode: the cPanel server signs and forwards (static IP / whitelist).
    return callGatewayProxy('payin', {
      morderno: input.morderno,
      amount: input.amount,
      paycode,
      callbackurl,
      redirecturl: safeUrl(input.redirecturl),
      clientip: input.clientip,
    }, env);
  }
  return callGatewayDirect('/pay/payin/create', payload, SIGNED_FIELDS.payinCreate, env);
}

export async function queryGatewayPayin(
  input: { orderno?: string; morderno?: string },
  env: PayEnv
): Promise<{ ok: boolean; data?: Record<string, unknown>; error?: string }> {
  const c = readConfig(env);
  const payload: Record<string, unknown> = {
    merchantno: c.merchantNo,
    orderno: input.orderno,
    morderno: input.morderno,
    timestamp: String(Date.now()),
  };
  if (c.proxyBase) return callGatewayProxy('query', { orderno: input.orderno, morderno: input.morderno }, env);
  return callGatewayDirect('/pay/payin/query', payload, SIGNED_FIELDS.payinQuery, env);
}

// ---------------------------------------------------------------------------
// Session helper (same cookie as functions/api/auth)
// ---------------------------------------------------------------------------
export interface SessionUser {
  id: string;
  name: string;
  email: string;
  referCode: string;
  role: string;
  balance: number;
}

export async function getSessionUser(db: D1Database, request: Request): Promise<SessionUser | null> {
  const sessionId = request.headers.get('Cookie')?.match(/(?:^|;\s*)tixhub_session=([^;]+)/)?.[1];
  if (!sessionId) return null;
  const session = await db
    .prepare('SELECT user_id FROM sessions WHERE id = ? AND expires_at > ?')
    .bind(sessionId, Date.now())
    .first<{ user_id: string }>();
  if (!session) return null;
  const user = await db
    .prepare('SELECT id, name, email, refer_code AS referCode, role, balance FROM users WHERE id = ?')
    .bind(session.user_id)
    .first<SessionUser>();
  return user ?? null;
}

// ---------------------------------------------------------------------------
// Idempotent D1 credit — same guarantee as the deposit-app wallet store:
// a deposit is credited exactly once, driven by the deposit_credits table.
// ---------------------------------------------------------------------------
const now = () => Date.now();

export interface DepositRow {
  morderno: string;
  user_id: string;
  method: string;
  amount: number;
  status: string;
  orderno: string | null;
  payurl: string | null;
  source: string;
  created_at: number;
  updated_at: number;
}

export async function getDepositRow(db: D1Database, morderno: string): Promise<DepositRow | null> {
  return db.prepare('SELECT * FROM deposits WHERE morderno = ?').bind(morderno).first<DepositRow>();
}

export async function createDepositRow(
  db: D1Database,
  row: { morderno: string; userId: string; method: string; amount: number; payurl?: string; source: string }
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO deposits (morderno, user_id, method, amount, status, orderno, payurl, source, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'pending', NULL, ?, ?, ?, ?)
       ON CONFLICT(morderno) DO NOTHING`
    )
    .bind(row.morderno, row.userId, row.method, row.amount, row.payurl ?? null, row.source, now(), now())
    .run();
}

export async function getUserBalance(db: D1Database, userId: string): Promise<number> {
  const row = await db.prepare('SELECT balance FROM users WHERE id = ?').bind(userId).first<{ balance: number }>();
  return row ? Number(row.balance) || 0 : 0;
}

/**
 * Applies a gateway Pay-in result to D1: updates the order row and — when the
 * gateway reports success (status === 1) — credits the user balance exactly once.
 */
export async function applyPayinResult(
  db: D1Database,
  input: {
    morderno: string;
    orderno?: string;
    status: number;
    amount?: string | number;
    payurl?: string;
    fallbackUserId?: string;
    fallbackMethod?: string;
    fallbackAmount?: number;
    source?: string;
  }
): Promise<{ found: boolean; credited: boolean; duplicate: boolean; balance?: number; userId?: string }> {
  const existing = await getDepositRow(db, input.morderno);
  const userId = existing?.user_id || input.fallbackUserId || '';
  if (!existing && !userId) return { found: false, credited: false, duplicate: false };

  const amountNum = Number(input.amount);
  const amount = Number.isFinite(amountNum) && amountNum > 0
    ? amountNum
    : Number(existing?.amount ?? input.fallbackAmount ?? 0);

  // Upsert the order row (keeps user_id / method / created_at of the first insert).
  await db
    .prepare(
      `INSERT INTO deposits (morderno, user_id, method, amount, status, orderno, payurl, source, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(morderno) DO UPDATE SET
         status = excluded.status,
         amount = CASE WHEN excluded.amount > 0 THEN excluded.amount ELSE deposits.amount END,
         orderno = COALESCE(excluded.orderno, deposits.orderno),
         payurl = COALESCE(excluded.payurl, deposits.payurl),
         updated_at = excluded.updated_at`
    )
    .bind(
      input.morderno,
      userId,
      existing?.method || input.fallbackMethod || 'bKash',
      amount,
      input.status === 1 ? 'success' : input.status === 2 ? 'failed' : 'pending',
      input.orderno ?? null,
      input.payurl ?? null,
      input.source || existing?.source || 'web',
      existing?.created_at ?? now(),
      now()
    )
    .run();

  if (input.status !== 1) {
    const balance = await getUserBalance(db, userId);
    return { found: true, credited: false, duplicate: false, balance, userId };
  }

  // Claim the credit — the deposit_credits PRIMARY KEY makes this idempotent.
  const claim = await db
    .prepare(
      `INSERT INTO deposit_credits (morderno, user_id, amount, created_at)
       SELECT ?, user_id, amount, ? FROM deposits WHERE morderno = ? AND status = 'success'
       ON CONFLICT(morderno) DO NOTHING`
    )
    .bind(input.morderno, now(), input.morderno)
    .run();
  const claimed = (claim as { meta?: { changes?: number } })?.meta?.changes === 1;
  if (claimed) {
    await db.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').bind(amount, userId).run();
  }
  const balance = await getUserBalance(db, userId);
  return { found: true, credited: claimed, duplicate: !claimed, balance, userId };
}
