# Xerin Store Integration Lab

An independent single-vendor online store (React + Django) with a separate, admin-only integration layer for
testing the **Xerin Market** external APIs.

> **Status of the Xerin integration:** built against the official **Xerin Universal Commerce API v1** docs
> (API key + secret headers, `GET /ping`, product upsert by `external_id`). No live Xerin call has been made
> yet, because the store's API key and secret aren't set. See [docs/XERIN_INTEGRATION.md](docs/XERIN_INTEGRATION.md).

| Area | URL (dev) | Who |
|---|---|---|
| Storefront | `http://localhost:5173/` | Public |
| Admin dashboard | `http://localhost:5173/admin` | Staff users |
| Xerin integration dashboard | `http://localhost:5173/integration` | Staff users |
| REST API | `http://localhost:8000/api/` | — |
| Django admin (fallback) | `http://localhost:8000/django-admin/` | Superusers |

## Features

**Storefront:** homepage (hero, featured, new arrivals, best sellers, categories, promo banners, newsletter,
footer), search, category and price filters, sorting, pagination, quick view, product page with gallery,
specifications, stock and related products, persistent cart (localStorage), checkout with Tanzanian
regions, Cash on Delivery, and a clearly labelled online-payment placeholder that is never marked paid.
Orders get unique numbers (`XL-YYMMDD-XXXXXX`) and a confirmation page.

**Admin:** token login, dashboard (sales, orders, products, customers, 14-day sales chart, recent orders), product
create/edit/delete with multi-image upload (type, size and Pillow checks), specifications, categories,
draft/published/archived status, featured and best-seller flags; orders with search, status and date filters and
status updates; customers with order history; store settings including logo.

**Xerin integration:** `GET /ping` credentials check, product push via `POST /products` (upsert by
`external_id`, payload-derived `Idempotency-Key`), per-product sync status, external-id mapping and retry, allowlisted API workspace (method, path, headers, body, then status, headers, body
and time), test history with filters, MOCK adapter suite, HMAC-verified webhook receiver with de-duplication,
and secret redaction in every log.

**Security:** password hashing (Django), token auth, staff-only admin and integration APIs, DRF throttling
(login 10/min), CORS allowlist, row locking at checkout to prevent overselling, upload validation, no stack
traces returned to clients, and production Xerin calls blocked unless explicitly allowed.

## Quick start (local, no Docker)

Requirements: Python 3.12+, Node 20+.

```bash
cp .env.example .env               # edit values as needed

# Backend
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_store        # 16 sample products + admin user (ADMIN_USERNAME / ADMIN_PASSWORD)
python manage.py runserver 8000

# Frontend (new terminal)
cd frontend
npm install
npm run dev                        # http://localhost:5173 (proxies /api and /media to :8000)
```

Default admin from `.env.example`: `admin` / `ChangeMe-Admin-2026`. **Change it after first login**, for example
with `python manage.py changepassword admin`.

Without `DATABASE_URL` the backend uses SQLite. For PostgreSQL set
`DATABASE_URL=postgres://user:pass@host:5432/dbname`, then run `migrate` and `seed_store`.

## Docker (PostgreSQL + Gunicorn + Nginx)

```bash
cp .env.example .env
docker compose up --build
# open http://localhost:8080
```

The backend container runs migrations, `collectstatic` and `seed_store` on start. Nginx serves the built SPA and
proxies `/api` and `/django-admin` to Django.

## Tests

```bash
cd backend && pytest -q            # 25 tests: auth, products, uploads, cart/checkout, inventory, Xerin adapter, webhooks
cd frontend && npm test            # cart logic unit tests
cd frontend && npm run build       # type-check + production build
```

Xerin tests in `backend/tests/test_xerin.py` are **MOCK tests**: they patch HTTP and never contact Xerin.

## Connecting to Xerin

1. In Xerin: **Integrations → Custom store**, enter your site URL, and copy the API key and secret (the secret
   is shown once).
2. In `.env`: `XERIN_BASE_URL=https://api.xerinmarketplace.com/api-hub/v1/integrations`, `XERIN_API_KEY=...`,
   `XERIN_API_SECRET=...`. Set `PUBLIC_MEDIA_BASE_URL` to the backend's public URL if uploaded images should be
   sent too.
3. Restart the backend, open `/integration`, and click **Ping Xerin (GET /ping)**. A pass marks the store verified
   in Xerin.
4. Push products from Admin → Products (sync icon), then use **Check pushed products' sync status**.
5. For webhooks, set `XERIN_WEBHOOK_SECRET` and register `https://<backend>/api/webhooks/xerin/` with
   `POST /webhooks` in the workspace.
6. Results are recorded as `LIVE_SANDBOX` (or `LIVE_PRODUCTION` when `XERIN_ENVIRONMENT=production` **and**
   `XERIN_ALLOW_PRODUCTION=true`). Only a real 2xx response is shown as `PASSED`.

## Environment variables

See [.env.example](.env.example). Key ones: `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS`,
`CORS_ALLOWED_ORIGINS`, `DATABASE_URL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `XERIN_BASE_URL`, `XERIN_API_KEY`,
`XERIN_API_SECRET`, `XERIN_WEBHOOK_SECRET`, `XERIN_ENVIRONMENT`, `XERIN_ALLOW_PRODUCTION`, `PUBLIC_MEDIA_BASE_URL`
(optional partner OAuth: `XERIN_CLIENT_ID`, `XERIN_CLIENT_SECRET`, `XERIN_TOKEN_PATH`).

## Project layout

```
backend/
  config/                 settings (env-driven), urls, safe exception handler
  apps/accounts/          login / logout / me (token auth)
  apps/catalog/           Category, Product, ProductImage, StoreSettings, seed_store command
  apps/orders/            Customer, Order, OrderItem, checkout, admin orders/customers/stats
  apps/integrations/      Xerin client, endpoint allowlist, sync, webhooks, mock suite, mappings, ApiTestResult
  tests/                  pytest suite
frontend/src/
  layouts/                StoreLayout, AdminLayout (sidebar, top bar, breadcrumbs)
  pages/store|admin|integration/
  components/ contexts/ hooks/ services/ lib/ types/
docker/                   Dockerfiles + nginx.conf
docs/                     Xerin integration design and verification status
postman/                  Postman collection
```

## Xerin API verification summary

| Operation | Status |
|---|---|
| Documentation | Official Universal Commerce API v1 docs received from Xerin |
| `GET /ping` (API key + secret) | Implemented per docs, MOCK-tested; **awaiting credentials** |
| `POST /products` upsert + Idempotency-Key | Implemented per docs, MOCK-tested; **awaiting credentials** |
| `GET /products/{external_id}` status | Implemented per docs, MOCK-tested; **awaiting credentials** |
| Bulk products, inventory, order events, webhook registration | Client methods / workspace; bodies for inventory, order events and webhook registration not shown in docs |
| Webhook receiver | HMAC-SHA256 in `X-Xerin-Signature` per docs, MOCK-tested |
| Successfully verified against live Xerin | **None yet** (no credentials) |

## Known limitations / remaining work

- Xerin: automatic stock push after checkout, scheduled bulk sync and order-event reporting are not automated
  yet (available manually in the workspace). Uploaded images need `PUBLIC_MEDIA_BASE_URL` to be sent.
- No real payment provider; online payment is a placeholder.
- Customer accounts (sign-up/login for shoppers) are not built; checkout is guest checkout.
- Newsletter form shows a confirmation but does not store sign-ups (no email provider).
- Delivery fee is fixed at zero; no tax rules.
- Docker files are provided but were not run in the build environment .
