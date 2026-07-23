# Order Flow

A small order-processing demo with an asynchronous fulfillment pipeline.

## Architecture

```
client (React/Vite :5173)
   │  REST
   ▼
server (Express :4000) ──► PostgreSQL (orders table)
   │  enqueue job
   ▼
Redis list "order-jobs"
   │  BRPOP
   ▼
worker (Node) ──► computes order total, writes back to PostgreSQL
```

Orders are created through the API in `pending` status. A separate worker
process consumes jobs from a Redis queue, computes the order total, and marks
the order `processed`. The client polls the API and renders live status.

## Components

| Directory | What it is |
|---|---|
| `server/` | Python/Flask REST API (`POST /api/orders`, `GET /api/orders`) |
| `worker/` | Node.js queue consumer computing totals |
| `client/` | React UI (order form + live order list) |

## Running locally

Requires PostgreSQL and Redis reachable locally (defaults:
`postgres://postgres:postgres@localhost:5432/postgres`, `redis://localhost:6379`,
override via `DATABASE_URL` / `REDIS_URL`).

```bash
# terminal 1 — API (auto-creates schema + demo seed rows on boot)
cd server && pip install -r requirements.txt && python app.py

# terminal 2 — worker
cd worker && npm install && npm start

# terminal 3 — client (proxies /api to :4000)
cd client && npm install && npm run dev
```

Open http://localhost:5173, create an order, watch it flip from
`pending` to `processed` with a computed total.
