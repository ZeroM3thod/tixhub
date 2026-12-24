# TixHub — Deposit System (cPanel Deposit Server Edition)

This build contains the cleaned-up deposit flow:

1. **Main website (`tixhub.win`, Cloudflare Pages + D1)** — the `/deposit` page UI
   is unchanged for users (bKash/Nagad → amount → পেমেন্ট করুন → pending →
   verified screen). All the old direct-gateway code, the login bridge and the
   manual fund-deposit form were **removed**. The backend now forwards every
   deposit to the cPanel deposit server as a signed JSON request and updates the
   balance when the signed callback arrives.
2. **cPanel deposit server (`deposit.tixhub.win`, Node.js on cPanel)** — a new,
   dedicated server that holds the gateway merchant keys, signs and creates the
   payments, shows the branded payment page, receives the gateway callback and
   forwards a verified JSON callback to the main website.

Nothing else changed — auth, withdraw, wallets, tickets, spin, scratch and all
other pages keep their old behavior.

---

## 1. How the new deposit flow works

```
tixhub.win (CF Pages)            deposit.tixhub.win (cPanel, static IP)         Payment Gateway
─────────────────────            ──────────────────────────────────────         ───────────────
/deposit  bKash/Nagad + amount
   │  POST /api/pay/deposit
   │  (logged-in session)
   │
   │  signed JSON ───────────►  POST /api/deposit/create
   │                            verify HMAC → create gateway pay-in ────►  /pay/payin/create
   │                            store transaction                          (from STATIC IP)
   │  ◄─── { payurl } ────────  returns payment page URL
   │
browser ─► deposit.tixhub.win/pay/<morderno>   (branded payment page)
   │        auto-opens gateway cashier → user pays
   │
   │                                                             gateway callback
   │                            POST /api/callbacks/payin  ◄──────────── (gateway → cPanel)
   │                            verify gateway MD5 sign + amount
   │
   │  signed JSON callback ───  POST https://tixhub.win/api/callbacks/deposit
   │  (retried until 200)         verify HMAC → credit balance EXACTLY ONCE
   │                              (deposit_credits PK makes it idempotent)
   │
poll /api/pay/transactions/<morderno>/refresh ──► status=1 → "পেমেন্ট ভেরিফাইড হয়েছে!"
```

Safety properties (money can never be lost or double-credited):

* The gateway only ever talks to the cPanel server (static IP whitelist).
* Every main-site ↔ cPanel message is HMAC-SHA256 signed (`DEPOSIT_API_SECRET`)
  with a timestamp, so forged/replayed requests are rejected.
* The gateway callback is verified with the gateway MD5/SHA256/RSA signature
  **and** the merchantno before anything is forwarded.
* Balance credit is idempotent on the main site (deposit_credits table) AND the
  status polling endpoint applies the same credit independently — so the
  callback path and the polling path can race without double-crediting.
* If the main site is unreachable, the cPanel server retries the callback
  (backoff + periodic sweep) until it is acknowledged.
* A late success callback always credits, even after the 15-minute UI timeout.

## 2. Deploy: main website (Cloudflare Pages)

1. **Apply the D1 migrations** (adds `users.balance`, `deposits`,
   `deposit_credits`; drops the old `bridge_tokens`):

   ```bash
   npx wrangler d1 migrations apply tixhub-db --remote
   ```

   No command line? Cloudflare dashboard → **Storage & Databases → D1 → SQL
   Console** → database `tixhub-db` → paste the whole
   `tixhub-database-fix.sql` file → Run.

2. **Set the variables** (Cloudflare Pages → your project → Settings →
   Environment variables — or keep them in `wrangler.toml`):

   | Variable | Value |
   | --- | --- |
   | `DEPOSIT_SERVER_URL` | `https://deposit.tixhub.win` |
   | `DEPOSIT_API_SECRET` | the shared secret (same on both servers) |

   **The old `PAYMENT_*` variables are no longer used** — you can delete them
   from the dashboard so the merchant keys live ONLY on the cPanel server.

3. Build & deploy:

   ```bash
   npm install
   npm run build
   npx wrangler pages deploy dist
   ```

## 3. Deploy: cPanel deposit server

Everything is in the separate package **`cpanel-deposit-server.zip`** — upload
it to your cPanel hosting, create a Node.js app ("Setup Node.js App"), fill in
the `.env` (merchant no, signing key, shared secret, callback base URL) and
restart. The full step-by-step walkthrough (with screenshots-style numbered
steps, IP whitelisting and testing) is in the setup guide document that
accompanies this zip.

## 4. Test checklist

1. Open `https://tixhub.win/deposit` logged in → select bKash → ৳100 → পেমেন্ট করুন.
2. The branded payment page opens on `deposit.tixhub.win/pay/<morderno>` and
   forwards to the gateway cashier.
3. Pay with the gateway sandbox/real account.
4. Within seconds the `/deposit` page flips to **পেমেন্ট ভেরিফাইড হয়েছে!** and
   the balance (also in the header and profile) has increased.
5. `POST https://deposit.tixhub.win/api/health` returns `{"ok":true,...}` —
   handy for a quick server check.
