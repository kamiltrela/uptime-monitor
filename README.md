# Uptime monitor & status page

[![Deploy](https://github.com/kamiltrela/uptime-monitor/actions/workflows/deploy.yml/badge.svg)](https://github.com/kamiltrela/uptime-monitor/actions/workflows/deploy.yml)

Live at **[status.kamiltrela.com](https://status.kamiltrela.com)**.

A self-hosted uptime monitor for every service on kamiltrela.com. A worker checks each endpoint on a schedule and records response times. When a service fails several checks in a row, the worker opens an incident and sends an alert, then resolves the incident automatically on recovery. A public status page shows current state, 90-day uptime and incident history.

![status page](docs/status.png)

## Stack

- **Next.js 16 + TypeScript**: status page and JSON API (`/api/status`, `/api/health`)
- **Node.js worker**: scheduled HTTP checks, incident logic, webhook alerts, data retention
- **PostgreSQL 16**: checks, incidents, monitors; plain SQL migrations
- **Vitest**: unit tests for incident and uptime logic, plus integration tests against a real Postgres in CI
- **Docker Compose** on a Caddy-fronted VPS, deployed by GitHub Actions ([vps-infrastructure](https://github.com/kamiltrela/vps-infrastructure))

## How it works

```
monitors.yml ──► worker ──► HTTP check every 60s ──► checks table
                   │                                     │
                   └── N failures in a row? ──► incidents table ──► webhook alert
                                                          │
browser ──► Next.js status page ◄── SQL aggregates ───────┘
```

- **Monitors as code.** `monitors.yml` is the source of truth. On startup the worker upserts it into the database and disables removed monitors without losing their history.
- **Incident logic is a pure function** (`src/lib/incidents.ts`), so it's fully unit tested. An incident opens after `failure_threshold` consecutive failures (default 3) and closes on the first success. A partial unique index guarantees at most one open incident per monitor.
- **Checks never overlap.** Each monitor has its own timer with a start-up jitter, and a slow check can't stack up behind itself.
- **Alerts** go to any Slack- or Discord-compatible webhook (`ALERT_WEBHOOK_URL`). A failing webhook is logged and never crashes the worker.
- **Structured JSON logs** on stdout, ready for the log explorer.
- **Retention:** checks older than 90 days are pruned every 6 hours.
- **Health checks:** `/api/health` returns 503 if the database is unreachable. The worker writes a heartbeat file that Docker's healthcheck reads.

## Run locally

```bash
cp .env.example .env                 # point DATABASE_URL at a local Postgres
npm install
npm run seed                         # 90 days of fake history (local only)
npm run dev                          # status page on :3000
npm run dev:worker                   # start checking for real
npm test                             # unit tests; DB tests run when DATABASE_URL is set
```

## Deploy

Pushing to `main` runs lint, typecheck and tests against Postgres, then builds one image (web + worker) and pushes it to GHCR. If `DEPLOY_ENABLED` is `true`, it then deploys to `/opt/apps/uptime-monitor` on the VPS.

Before the first deploy, create `/opt/apps/uptime-monitor/.env` on the server:

```
POSTGRES_PASSWORD=<long random string>
ALERT_WEBHOOK_URL=<optional webhook>
```

Then set the repo secrets and variables listed at the top of `.github/workflows/deploy.yml`.

## Part of kamiltrela.com

Every project runs on one self-managed VPS. The others:

- **Portfolio**: [kamiltrela.com](https://kamiltrela.com) · [source](https://github.com/kamiltrela/portfolio)
- **Helpdesk**: [helpdesk.kamiltrela.com](https://helpdesk.kamiltrela.com) · [source](https://github.com/kamiltrela/helpdesk)
- **Log explorer**: [logs.kamiltrela.com](https://logs.kamiltrela.com) · [source](https://github.com/kamiltrela/log-explorer)
- **Infrastructure and Grafana**: [grafana.kamiltrela.com](https://grafana.kamiltrela.com) · [source](https://github.com/kamiltrela/vps-infrastructure)
