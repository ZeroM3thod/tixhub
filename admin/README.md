# TixHub Admin Panel

Admin control panel for [TixHub](https://github.com/ZeroM3thod/tixhub) — a standalone Vite + React 19 + TypeScript app (Tailwind CSS 3).

## Development

```bash
cd admin
npm install
npm run dev
```

## Build

```bash
cd admin
npm run build
npm run preview
```

## Structure

- `src/App.tsx` — the full admin panel (single-file app): dashboard, user management, ticket packages, deposits, withdrawals, spin wheel, refer commission, salary milestones and platform settings.
- `public/_redirects` — SPA fallback rule (`/* /index.html 200`) for static hosting.
