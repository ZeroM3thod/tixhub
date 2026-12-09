interface D1Result<T> { results: T[] }
interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<unknown>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
}
interface D1Database { prepare(query: string): D1Statement }
interface Env { DB: D1Database }
type PagesFunction<E> = (context: { request: Request; env: E }) => Response | Promise<Response>;

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const userQuery = 'SELECT id, name, email, refer_code AS referCode, role, withdraw_pin_hash IS NOT NULL AS hasWithdrawPin FROM users WHERE id = ?';
const randomCode = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');
const hashPassword = async (password: string, salt = crypto.getRandomValues(new Uint8Array(16))) => {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100_000 }, key, 256);
  return { salt: btoa(String.fromCharCode(...salt)), hash: btoa(String.fromCharCode(...new Uint8Array(bits))) };
};

export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
  const url = new URL(request.url);
  const route = url.pathname.replace('/api/auth', '').replace(/\/$/, '') || '/';
  const sessionId = request.headers.get('Cookie')?.match(/(?:^|;\s*)tixhub_session=([^;]+)/)?.[1];
  if (request.method === 'GET' && route === '/me') {
    if (!sessionId) return json({ error: 'Unauthorized' }, 401);
    const session = await env.DB.prepare('SELECT user_id FROM sessions WHERE id = ? AND expires_at > ?').bind(sessionId, Date.now()).first<{ user_id: string }>();
    const user = session && await env.DB.prepare(userQuery).bind(session.user_id).first();
    return user ? json({ user }) : json({ error: 'Unauthorized' }, 401);
  }
  if (request.method === 'POST' && (route === '/signup' || route === '/signin')) {
    let body: { name?: string; email?: string; password?: string; referCode?: string | null };
    try { body = await request.json(); } catch { return json({ error: 'Invalid request' }, 400); }
    const email = body.email?.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !body.password || body.password.length < 8 || body.password.length > 128) return json({ error: 'Valid email and 8–128 character password required' }, 400);
    let userId: string;
    if (route === '/signup') {
      const name = body.name?.trim();
      if (!name || name.length > 100) return json({ error: 'Valid name required' }, 400);
      if (body.referCode && !await env.DB.prepare('SELECT id FROM users WHERE refer_code = ?').bind(body.referCode).first()) return json({ error: 'Invalid referral code' }, 400);
      const password = await hashPassword(body.password);
      userId = crypto.randomUUID();
      let created = false;
      for (let attempt = 0; attempt < 10 && !created; attempt++) {
        const code = randomCode();
        try {
          await env.DB.prepare('INSERT INTO users (id, name, email, password_hash, password_salt, refer_code, referred_by, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
            .bind(userId, name, email, password.hash, password.salt, code, body.referCode || null, 'user', Date.now()).run();
          created = true;
        } catch (error) {
          if (await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first()) return json({ error: 'Email already registered' }, 409);
          if (attempt === 9) throw error;
        }
      }
    } else {
      const row = await env.DB.prepare('SELECT id, password_hash, password_salt FROM users WHERE email = ?').bind(email).first<{ id: string; password_hash: string; password_salt: string }>();
      if (!row) return json({ error: 'Invalid email or password' }, 401);
      const test = await hashPassword(body.password, Uint8Array.from(atob(row.password_salt), (c) => c.charCodeAt(0)));
      if (test.hash !== row.password_hash) return json({ error: 'Invalid email or password' }, 401);
      userId = row.id;
    }
    const user = await env.DB.prepare(userQuery).bind(userId).first();
    const id = crypto.randomUUID();
    await env.DB.prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)').bind(id, userId, Date.now() + 30 * 86400000).run();
    return new Response(JSON.stringify({ user }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Set-Cookie': `tixhub_session=${id}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000` } });
  }
  if (request.method === 'POST' && route === '/withdraw-pin') {
    if (!sessionId) return json({ error: 'Unauthorized' }, 401);
    const session = await env.DB.prepare('SELECT user_id FROM sessions WHERE id = ? AND expires_at > ?').bind(sessionId, Date.now()).first<{ user_id: string }>();
    if (!session) return json({ error: 'Unauthorized' }, 401);
    let body: { currentPin?: string; newPin?: string; confirmPin?: string };
    try { body = await request.json(); } catch { return json({ error: 'Invalid request' }, 400); }
    if (!/^\d{4,6}$/.test(body.newPin || '') || body.newPin !== body.confirmPin) return json({ error: 'নতুন পিন ৪-৬ সংখ্যা হতে হবে এবং দুটি পিন মিলতে হবে' }, 400);
    const existing = await env.DB.prepare('SELECT withdraw_pin_hash, withdraw_pin_salt FROM users WHERE id = ?').bind(session.user_id).first<{ withdraw_pin_hash: string | null; withdraw_pin_salt: string | null }>();
    if (existing?.withdraw_pin_hash) {
      if (!body.currentPin || !existing.withdraw_pin_salt || (await hashPassword(body.currentPin, Uint8Array.from(atob(existing.withdraw_pin_salt), (c) => c.charCodeAt(0)))).hash !== existing.withdraw_pin_hash) return json({ error: 'বর্তমান পিনটি সঠিক নয়' }, 400);
    }
    const pin = await hashPassword(body.newPin);
    await env.DB.prepare('UPDATE users SET withdraw_pin_hash = ?, withdraw_pin_salt = ? WHERE id = ?').bind(pin.hash, pin.salt, session.user_id).run();
    return json({ ok: true });
  }
  if (route === '/wallets' && request.method === 'GET') {
    if (!sessionId) return json({ error: 'Unauthorized' }, 401);
    const session = await env.DB.prepare('SELECT user_id FROM sessions WHERE id = ? AND expires_at > ?').bind(sessionId, Date.now()).first<{ user_id: string }>();
    if (!session) return json({ error: 'Unauthorized' }, 401);
    const wallets = await env.DB.prepare('SELECT id, method, number FROM wallets WHERE user_id = ? ORDER BY created_at').bind(session.user_id).all();
    return json({ wallets: wallets.results });
  }
  if (route === '/wallets' && request.method === 'POST') {
    if (!sessionId) return json({ error: 'Unauthorized' }, 401);
    const session = await env.DB.prepare('SELECT user_id FROM sessions WHERE id = ? AND expires_at > ?').bind(sessionId, Date.now()).first<{ user_id: string }>();
    if (!session) return json({ error: 'Unauthorized' }, 401);
    let body: { method?: string; number?: string; pin?: string };
    try { body = await request.json(); } catch { return json({ error: 'Invalid request' }, 400); }
    if (!['bKash', 'Nagad'].includes(body.method || '') || !/^01\d{9}$/.test(body.number || '') || !/^\d{4,6}$/.test(body.pin || '')) return json({ error: 'Valid wallet, 11-digit number, and withdrawal PIN required' }, 400);
    const user = await env.DB.prepare('SELECT withdraw_pin_hash, withdraw_pin_salt FROM users WHERE id = ?').bind(session.user_id).first<{ withdraw_pin_hash: string | null; withdraw_pin_salt: string | null }>();
    if (!user?.withdraw_pin_hash || !user.withdraw_pin_salt) return json({ error: 'আগে উইথড্র পিন সেট করুন' }, 400);
    const pin = await hashPassword(body.pin, Uint8Array.from(atob(user.withdraw_pin_salt), (c) => c.charCodeAt(0)));
    if (pin.hash !== user.withdraw_pin_hash) return json({ error: 'উইথড্র পিন সঠিক নয়' }, 400);
    const count = await env.DB.prepare('SELECT COUNT(*) AS count FROM wallets WHERE user_id = ?').bind(session.user_id).first<{ count: number }>();
    const sameMethod = await env.DB.prepare('SELECT id FROM wallets WHERE user_id = ? AND method = ?').bind(session.user_id, body.method).first();
    if (!sameMethod && (count?.count || 0) >= 2) return json({ error: 'সর্বোচ্চ ২টি ওয়ালেট যুক্ত করা যাবে' }, 409);
    try {
      await env.DB.prepare('INSERT INTO wallets (id, user_id, method, number, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id, method) DO UPDATE SET number = excluded.number')
        .bind(crypto.randomUUID(), session.user_id, body.method, body.number, Date.now()).run();
    } catch { return json({ error: 'এই নম্বরটি ইতিমধ্যে যুক্ত আছে' }, 409); }
    const wallets = await env.DB.prepare('SELECT id, method, number FROM wallets WHERE user_id = ? ORDER BY created_at').bind(session.user_id).all();
    return json({ wallets: wallets.results });
  }
  if (request.method === 'POST' && route === '/signout') {
    if (sessionId) await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(sessionId).run();
    return new Response('{}', { headers: { 'Content-Type': 'application/json', 'Set-Cookie': 'tixhub_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0' } });
  }
  return json({ error: 'Not found' }, 404);
};
