# YouTube Insider

YouTube Insider is a channel-research workspace for COMP 3500SEF. It imports public YouTube channel data, classifies videos with DeepSeek, and turns one to three channels into filters, charts, tables and AI-written channel summaries.

**Live application:** <https://youtube-insider.pages.dev/dashboard>

The complete application is already deployed. The marker can open the link above without installing anything, creating an account or providing an API key. The same full application can also be run locally (see below), still without any key.

## Requirements

- Node.js 22 or newer
- npm 10 or newer
- A modern browser (Chrome, Edge or Firefox)
- An internet connection for live mode; the local dev server connects to the deployed backend
- Windows, macOS or Linux

## Run locally

```powershell
npm ci
npm run dev
```

Open:

```text
http://localhost:5173/dashboard
```

The default `/dashboard` runs the full live application. The Vite dev server proxies `/api` to the deployed Cloudflare Pages backend, which keeps the Supabase, YouTube and DeepSeek credentials on the server. The marker therefore does not need a Supabase project or any API key: real YouTube imports, AI classification and AI channel summaries work locally.

For fictional sample data without using the backend, open:

```text
http://localhost:5173/dashboard?mode=demo
```

Demo mode needs no internet connection and every interactive part works: channel selection, filters, charts, cross-analysis, card/table views, video detail dialogs, label editing, English/Traditional Chinese switching and light/dark themes.

Live mode uses the shared deployed backend and its rate limits. The demo mode is the fastest way to inspect the interface without importing data.

## Project structure

| Path | Purpose |
| --- | --- |
| `src/features/research/` | Channel workspace, filters, charts, video results and the AI summary card |
| `src/pages/dashboard-page.tsx` | Demo / real mode switch and workspace composition |
| `src/components/ui/` | Shared interface components |
| `backend/src/` | API routes, YouTube/DeepSeek providers, classification, queues and channel summaries |
| `supabase/schemas/` | PostgreSQL schemas for videos, classifications, workspaces and queues |
| `supabase/functions/` | Supabase Edge Function entry points |
| `functions/api/` | Cloudflare Pages API proxy that forwards to the Supabase backend |
| `scripts/` | Edge bundling, hosted checks and local setup helpers |

## Tech stack

- React 19, TypeScript, Vite 8
- Tailwind CSS 4 and Base UI components
- Recharts
- Supabase (Postgres, Edge Functions, private queues and Cron)
- Cloudflare Pages and Pages Functions
- YouTube Data API and DeepSeek API

## Troubleshooting

- **`/dashboard` shows a backend message** — check the internet connection and that <https://youtube-insider.pages.dev/dashboard> is reachable, or use `/dashboard?mode=demo` for sample data.
- **Port 5173 is already in use** — run `npm run dev -- --port 5174` and open `http://localhost:5174/dashboard` (live) or `http://localhost:5174/dashboard?mode=demo`.
- **`npm ci` fails on an older Node** — check `node -v`; Node 22 or newer is required.
