// ---------------------------------------------------------------------------
// TixHub deposit module (main website side).
//
// The main website NO LONGER talks to the payment gateway directly and it does
// NOT hold the gateway merchant keys. Every deposit is executed by the cPanel
// deposit server (https://deposit.tixhub.win) — that is the only server with a
// static IP, which is what the payment gateway whitelists.
//
// Communication with the cPanel server is a signed JSON API:
//   * every request carries two headers:
//       X-Deposit-Timestamp : current epoch millis
//       X-Deposit-Sign      : HMAC-SHA256( `${timestamp}.${rawBody}`, secret )
//   * the same secret (DEPOSIT_API_SECRET) is configured on both servers.
//   * the cPanel server forwards verified gateway callbacks to
//       POST /api/callbacks/deposit   (signed exactly the same way)
//     and this module credits the user balance exactly once (deposit_credits).
// ---------------------------------------------------------------------------

export interface D1Result<T> { results: T[]; meta?: { changes?: number } }
export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<unknown>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
}
export interface D1Database { prepare(query: string): D1Statement }

export interface DepositEnv {
  DB: D1Database;
  // Base URL of the cPanel deposit server, e.g. https://deposit.tixhub.win
  DEPOSIT_SERVER_URL?: string;
  // Shared HMAC secret — MUST match DEPOSIT_API_SECRET on the cPanel server.
  DEPOSIT_API_SECRET?: string;
}

export const MIN_DEPOSIT = 100;
export const MAX_DEPOSIT = 50000;

// A pending deposit request auto-cancels after 15 minutes (UI only).
// A gateway success callback that arrives later is still credited exactly
// once — money is never lost because of the timeout.
export const DEPOSIT_TIMEOUT_MS = 15 * 60 * 1000;
export const DEPOSIT_TIMEOUT_MESSAGE = 'সময় শেষ (১৫ মিনিট) — পেমেন্ট নিশ্চিত হয়নি, ডিপোজিট রিকুয়েস্ট অটো বাতিল হয়েছে।';

export const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

// Turn an unexpected server error (bad DB migration, deposit server outage, …)
// into a readable JSON response, so the app never receives a non-JSON error
// body that crashes JSON.parse in the browser.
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
// HMAC signing for the JSON connection with the cPanel deposit server
// ---------------------------------------------------------------------------
export function depositConfigStatus(env: DepositEnv) {
  const missing: string[] = [];
  if (!env.DEPOSIT_SERVER_URL) missing.push('DEPOSIT_SERVER_URL');
  if (!env.DEPOSIT_API_SECRET) missing.push('DEPOSIT_API_SECRET');
  return { configured: missing.length === 0, missing };
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Verifies an incoming signed request from the cPanel deposit server
 * (used by /api/callbacks/deposit). Rejects replays older than 10 minutes.
 */
export async function verifyDepositSignature(
  request: Request,
  rawBody: string,
  secret: string,
): Promise<{ verified: boolean; reason?: string }> {
  const timestamp = request.headers.get('X-Deposit-Timestamp') || '';
  const received = (request.headers.get('X-Deposit-Sign') || '').trim().toLowerCase();
  if (!timestamp || !received) return { verified: false, reason: 'Missing signature headers' };
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return { verified: false, reason: 'Bad timestamp' };
  if (Math.abs(Date.now() - ts) > 10 * 60 * 1000) return { verified: false, reason: 'Timestamp out of range (replay?)' };
  const expected = await hmacSha256Hex(secret, `${timestamp}.${rawBody}`);
  return safeEquals(expected, received)
    ? { verified: true }
    : { verified: false, reason: 'Signature mismatch (check DEPOSIT_API_SECRET on both servers)' };
}

/** Signs an outgoing request body for the cPanel deposit server. */
async function depositHeaders(secret: string, rawBody: string): Promise<Record<string, string>> {
  const timestamp = String(Date.now());
  return {
    'Content-Type': 'application/json; charset=utf-8',
    Accept: 'application/json',
    'X-Deposit-Timestamp': timestamp,
    'X-Deposit-Sign': await hmacSha256Hex(secret, `${timestamp}.${rawBody}`),
  };
}

export interface DepositServerResult {
  ok: boolean;
  httpStatus: number;
  data?: Record<string, unknown>;
  error?: string;
}

/**
 * Signed JSON call to the cPanel deposit server. Always resolves with a
 * parsed envelope — network errors and non-JSON replies become { ok:false }.
 */
export async function callDepositServer(
  env: DepositEnv,
  method: 'GET' | 'POST',
  path: string,
  body?: Record<string, unknown>,
  timeoutMs = 20000,
): Promise<DepositServerResult> {
  const base = (env.DEPOSIT_SERVER_URL || '').trim().replace(/\/+$/, '');
  const secret = (env.DEPOSIT_API_SECRET || '').trim();
  if (!base || !secret) {
    return { ok: false, httpStatus: 0, error: 'Deposit server is not configured (DEPOSIT_SERVER_URL / DEPOSIT_API_SECRET).' };
  }
  const rawBody = body === undefined ? '' : JSON.stringify(body);
  try {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: await depositHeaders(secret, rawBody),
      body: method === 'POST' ? rawBody : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
    let parsed: Record<string, unknown> | null = null;
    try { parsed = await res.json() as Record<string, unknown>; } catch { /* non-JSON */ }
    const ok = res.ok && parsed?.ok === true;
    return {
      ok,
      httpStatus: res.status,
      data: parsed && typeof parsed === 'object' ? parsed : undefined,
      error: ok ? undefined
        : (typeof parsed?.error === 'string' && parsed.error)
          || `Deposit server returned HTTP ${res.status}`,
    };
  } catch (err) {
    return { ok: false, httpStatus: 0, error: err instanceof Error ? err.message : 'Deposit server request failed.' };
  }
}

// ---------------------------------------------------------------------------
// Amount / order helpers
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
// Idempotent D1 credit — a deposit is credited exactly once, driven by the
// deposit_credits table. Called from BOTH the cPanel server callback and the
// status-polling endpoint, so double delivery can never double the balance.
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

export async function findDepositByOrderNo(db: D1Database, orderno: string): Promise<DepositRow | null> {
  if (!orderno) return null;
  return db.prepare('SELECT * FROM deposits WHERE orderno = ?').bind(orderno).first<DepositRow>();
}

/**
 * Applies a pay-in result reported by the cPanel deposit server (which has
 * already verified the gateway signature). status: 1 = success, 2 = failed.
 * Credits the user balance EXACTLY ONCE via the deposit_credits primary key,
 * even when the callback and a status poll arrive at the same moment, or a
 * late callback arrives after the 15-minute UI timeout.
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
         status = CASE WHEN deposits.status = 'success' AND ? = 2 THEN deposits.status ELSE excluded.status END,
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
      now(),
      input.status,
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

export { safeUrl };
