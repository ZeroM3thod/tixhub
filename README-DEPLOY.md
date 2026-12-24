# TixHub — Payment Gateway Update (Bridge + Main-Site Deposit)

This update contains the two changes:

1. **cPanel deposit server (`deposit-app`)** — brand-new TixHub-style deposit page
   (bKash + Nagad only → amount → payment), a login bridge with the main website,
   and automatic balance sync into the tixhub D1 database after every successful
   deposit. Back button and post-payment redirect go to the main site.
2. **Main website (`tixhub2`, Cloudflare Pages)** — a new standalone deposit page at
   **`/deposit`** powered by the same server logic (ported to Pages Functions with
   D1 as storage), plus the bridge redirect on the deposit buttons.

Nothing else was changed — all existing endpoints, the manual "ফান্ড ডিপোজিট" form
(now at `/fund-deposit`), the profile page and every other button keep their old
behavior.

---

## 1. How the bridge works

```
tixhub.win                     deposit.tixhub.win (cPanel)            Cloudflare D1 (REST)
──────────                     ───────────────────────────            ────────────────────
click deposit button
   │
   │  POST /api/bridge/deposit-url
   │  (creates a one-time token) ───────────────────────────────► bridge_tokens INSERT
   │
redirect ────────────────────►  /?bridge=<token>
                                   │
                                   │  POST /api/bridge/login
                                   │  validates token ──────────────────► bridge_tokens
                                   │  (single-use, 10 min TTL)           UPDATE used_at
                                   │
                                logged in as the SAME user,
                                sees his tixhub balance
                                   │
                                bKash / Nagad → amount → পেমেন্ট
                                   │
                                gateway callback / status query
                                   │
                                   │  credits wallet ───────────────────► deposit_credits
                                   │  (idempotent, exactly once)          + users.balance +=
                                   │
success screen ───────────────►  auto-redirect to tixhub.win/deposit
(back button → tixhub.win)      (balance already updated there)
```

## 2. Deploy: main website (Cloudflare Pages)

1. **Apply the D1 migration** (adds `users.balance`, `deposits`, `deposit_credits`,
   `bridge_tokens` tables) — run locally once against the production database:

   ```bash
   npx wrangler d1 migrations apply tixhub-db --remote
   ```

   No command line? Do it in the dashboard instead:
   Cloudflare dashboard → **Storage & Databases → D1 SQL Console** → pick
   database `tixhub-db` → run the three files from `migrations/console/` in
   order (step1, step2, step3) — each is one statement per line, no comments,
   and safe to run twice. Do NOT paste the whole `0004_gateway_deposits.sql`
   in one go: the console can split it incorrectly (that produces
   “no such table: main.bridge_tokens”).

   ⚠️ Do not skip this step: without the migration every gateway/bridge API
   call fails with a raw database error (the browser shows
   “JSON.parse: unexpected character” and the deposit page won't open).

2. **Deploy the project** as before (Pages build output `dist/`, functions in
   `functions/`). Deploy with `npx wrangler pages deploy dist` or connect the repo.

3. **Environment variables** — already set in `wrangler.toml [vars]`:
   `PAYMENT_API_BASE_URL`, `PAYMENT_MERCHANT_NO`, `PAYMENT_SIGN_TYPE`,
   `PAYMENT_SIGNING_KEY`, `PAYMENT_CALLBACK_BASE_URL`, `DEPOSIT_SITE_URL`.
   To rotate the signing key, change it in the Pages dashboard
   (Settings → Environment variables) — dashboard values override wrangler.toml.

4. Done. `/deposit` is live; deposit buttons (header "+ Add", fund page "ডিপোজিট")
   now redirect to the cPanel deposit site logged in as the same user.

> **If the gateway rejects requests coming from Cloudflare IPs** (you said the
> gateway needs the cPanel static IP): uncomment `PAYMENT_PROXY_BASE_URL` in
> `wrangler.toml` (or add it in the dashboard) with the value
> `https://deposit.tixhub.win`. The main site will then route all gateway calls
> through your cPanel server automatically — no other change needed. Callbacks
> still go to `tixhub.win/api/callbacks/payin`.

## 3. Deploy: cPanel deposit server (`deposit-app`)

1. Upload the zip and extract it over the existing deployment (same structure —
   `server.mjs`, `dist/`, `node_modules/`, `data/`, `loader.cjs`).
2. **Edit `.env`** and fill in the two Cloudflare values (this is the
   "Cloudflare REST API for database access" step):

   ```env
   CLOUDFLARE_ACCOUNT_ID=<your Cloudflare account id>
   CLOUDFLARE_API_TOKEN=<API token with D1 Edit permission>
   CLOUDFLARE_D1_DATABASE_ID=72676ce6-a43b-4d30-a266-2c9d6457f86d
   MAIN_SITE_URL=https://tixhub.win
   ```

   - Account ID: Cloudflare dashboard → Workers & Pages → right sidebar.
   - API token: My Profile → API Tokens → Create Token → Custom token →
     Account → **D1 → Edit** (scope it to the tixhub account).
3. Restart the Node app (cPanel → Setup Node.js App → Restart, or touch
   `tmp/restart.txt`).
4. Verify: open `https://deposit.tixhub.win/api/bridge/session` — it should answer
   JSON with `mainSiteUrl`. If you get a 503, the Cloudflare values in `.env` are
   missing/wrong.

## 4. Test checklist after deployment

- [ ] Log in on tixhub.win → click the balance-card **"+ Add"** (or fund page
      **ডিপোজিট**) → lands on deposit.tixhub.win already logged in, name + balance shown.
- [ ] Back arrow (top-left) on the deposit page → returns to tixhub.win.
- [ ] Pay ৳100–500 with bKash/Nagad → success screen → auto-redirect to
      `tixhub.win/deposit` → balance updated.
- [ ] Direct URL `tixhub.win/deposit` → the new standalone deposit page (not linked
      from the profile page), same flow with the main-site UI.
- [ ] The old manual form still opens from the hub "TOP-UP" / tickets "টপ-আপ"
      buttons at `tixhub.win/fund-deposit`.

## 5. Files changed

**tixhub2 (Cloudflare)**
- `migrations/0004_gateway_deposits.sql` (new)
- `functions/_shared/payment.ts` (new — gateway signing/verification + D1 credit logic)
- `functions/api/pay/[[path]].ts`, `functions/api/callbacks/[[path]].ts`, `functions/api/bridge/[[path]].ts` (new)
- `src/App.tsx` (new `/deposit` page, balance sync, deposit buttons → bridge redirect)
- `wrangler.toml` (`[vars]`), `.env`, `.dev.vars`, `dist/` (rebuilt)

**deposit-app (cPanel)**
- `dist/index.html` (completely new TixHub-style UI — old AI Studio UI removed)
- `server.mjs` (bridge login/session endpoints, D1 REST sync after credit — all
  existing endpoints untouched)
- `.env` (new bridge section)

## 6. Domain note

You mentioned `deposit.tixhub.com` — the configs use **`deposit.tixhub.win`**
(matching `PAYMENT_CALLBACK_BASE_URL` already in your `.env`). If the real domain
is different, set it in `wrangler.toml [vars] → DEPOSIT_SITE_URL` and in the
deposit-app `.env → MAIN_SITE_URL` for the reverse direction.
