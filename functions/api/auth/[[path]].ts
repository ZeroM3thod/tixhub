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
const userQuery = 'SELECT id, name, email, refer_code AS referCode, role FROM users WHERE id = ?';
const randomCode = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');
const hashPassword = async (password: string, salt = crypto.getRandomValues(new Uint8Array(16))) => {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 310_000 }, key, 256);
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
  if (request.method === 'POST' && route === '/signout') {
    if (sessionId) await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(sessionId).run();
    return new Response('{}', { headers: { 'Content-Type': 'application/json', 'Set-Cookie': 'tixhub_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0' } });
  }
  return json({ error: 'Not found' }, 404);
};
