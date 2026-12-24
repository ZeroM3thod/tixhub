# TixHub — Main Website

React (Vite + Tailwind) mobile-first app deployed on **Cloudflare Pages** with
**D1** as the database and **Pages Functions** for the API.

* Auth, wallets, withdraw, tickets, spin, scratch, refer — unchanged.
* **Deposit (auto)**: `/deposit` page → backend forwards the request as signed
  JSON to the cPanel deposit server (`deposit.tixhub.win`), which talks to the
  payment gateway (static IP whitelisting). Verified payments come back as a
  signed callback to `/api/callbacks/deposit` and the balance is credited
  exactly once. See `README-DEPLOY.md` for the deployment details.

## Develop

```bash
npm install
npm run dev          # local dev server
npm run build        # production build to dist/
npx wrangler pages deploy dist   # deploy to Cloudflare Pages
```

## Variables (wrangler.toml [vars] or Pages environment variables)

| Variable | Meaning |
| --- | --- |
| `DEPOSIT_SERVER_URL` | Base URL of the cPanel deposit server |
| `DEPOSIT_API_SECRET` | Shared HMAC secret (same value on both servers) |
