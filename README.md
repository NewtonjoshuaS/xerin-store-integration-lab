# Xerin Store Integration Lab

![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![Django](https://img.shields.io/badge/Django-5.1-092E20?logo=django&logoColor=white)
![DRF](https://img.shields.io/badge/DRF-3.15-A30000)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Tests](https://img.shields.io/badge/tests-29%20backend%20%2B%203%20frontend%20passing-brightgreen)

An independent single-vendor online store built with React and Django. It includes an admin dashboard and a
separate, admin-only layer that connects the store to **Xerin Market** through the official **Xerin Universal
Commerce API v1**.

* **Customers** browse products, add them to a cart and check out with Cash on Delivery.
* **Staff** manage products, orders and customers in the admin dashboard.
* **Staff** push products to Xerin, check their sync status and test any documented Xerin endpoint from the
  integration dashboard. Every request is logged, with secrets redacted.

> **Xerin status:** the integration follows the official API docs (API key + secret headers, `GET /ping`,
> product upsert by `external_id`, Idempotency-Key, signed webhooks). It is covered by MOCK tests. It **has not
> yet been confirmed with a live call**, because that needs the store's API key and secret. Details are in
> [docs/XERIN_INTEGRATION.md](docs/XERIN_INTEGRATION.md).

## Contents

- [Documentation](#documentation)
- [Features](#features)
- [Quick start](#quick-start)
- [Hosting](#hosting)
- [Docker](#docker)
- [Tests](#tests)
- [Connecting to Xerin](#connecting-to-xerin)
- [Configuration](#configuration)
- [Project layout](#project-layout)
- [Xerin verification status](#xerin-verification-status)
- [Known limitations](#known-limitations)

## Documentation

| Document | What it covers |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System diagram, tech stack, data model, checkout and sync flows, security model |
| [docs/API.md](docs/API.md) | Every REST endpoint with parameters, request bodies and example responses |
| [docs/XERIN_INTEGRATION.md](docs/XERIN_INTEGRATION.md) | Xerin auth, endpoints, field mapping, idempotency, errors, webhooks, open questions |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Step-by-step hosting on Supabase (database) + Render (API) + Vercel (frontend) |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Dev setup, where code goes, integration rules, code and commit style |
| [SECURITY.md](SECURITY.md) | Reporting vulnerabilities and handling Xerin credentials |
| [Postman collection](postman/xerin-store-lab.postman_collection.json) | Ready-made requests for every endpoint |

## Features

| Area | URL (dev) | Who | Highlights |
|---|---|---|---|
| Storefront | `http://localhost:5173/` | Public | Hero, featured, new arrivals, best sellers, search, filters, quick view, gallery, cart, checkout |
| Admin dashboard | `http://localhost:5173/admin` | Staff | Sales stats and chart, product CRUD with image upload, orders, customers, store settings |
| Xerin integration | `http://localhost:5173/integration` | Staff | Ping, product push and status, API workspace, request history, MOCK suite, webhooks |
| REST API | `http://localhost:8000/api/` | — | See [docs/API.md](docs/API.md) |
| Django admin | `http://localhost:8000/django-admin/` | Superusers | Fallback data access |

**Storefront:**

* Pages: homepage sections (hero, categories, promo banners, newsletter), a product page with specifications,
  stock and related products, and an order confirmation page.
* Shopping: a cart saved in the browser, and checkout with Tanzanian regions.
* Payment: Cash on Delivery, plus a clearly labelled online-payment placeholder that never marks an order paid.
* Orders get unique numbers (`XL-YYMMDD-XXXXXX`).

**Admin:**

* Token login.
* Products: draft/published/archived status, featured and best-seller flags, specifications, categories, and
  multi-image upload with type, size and image-decode checks.
* Orders: search, status and date filters, and status updates.
* Customers with their order history.
* Store settings, including the logo.

**Xerin integration:**

* `GET /ping` credentials check.
* Product push with `POST /products`: upsert by `external_id`, with an `Idempotency-Key` derived from the payload.
* Per-product sync status, external-id mapping and retry.
* An allowlisted API workspace that shows the request and response headers, body and timing.
* Filterable test history and a MOCK adapter suite.
* An HMAC-verified webhook receiver with de-duplication.
* Secret redaction in every log.

**Security:**

* Hashed passwords, token auth, and staff-only admin and integration APIs.
* Throttling, with login limited to 10/min, and a CORS allowlist.
* Row locking at checkout to prevent overselling, and upload validation.
* Safe error responses with no stack traces.
* Production Xerin calls blocked unless explicitly allowed.

## Quick start

Requirements: Python 3.12+ and Node 20+.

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

The default admin from `.env.example` is `admin` / `ChangeMe-Admin-2026`. **Change it after first login**, for
example with `python manage.py changepassword admin`.

Without `DATABASE_URL`, the backend uses SQLite. For PostgreSQL, set
`DATABASE_URL=postgres://user:pass@host:5432/dbname` and then run `migrate` and `seed_store`.

## Hosting

The project is set up for **Supabase** (PostgreSQL), **Render** (Django API, via [`render.yaml`](render.yaml)) and
**Vercel** (React frontend, via [`frontend/vercel.json`](frontend/vercel.json)). You don't need Docker. Follow
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) step by step.

## Docker

```bash
cp .env.example .env
docker compose up --build
# open http://localhost:8080
```

This runs PostgreSQL, Django under Gunicorn, and Nginx. The backend container runs migrations, `collectstatic`
and `seed_store` on start. Nginx serves the built SPA and proxies `/api` and `/django-admin` to Django. For
hosting options, see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Tests

```bash
cd backend && pytest -q            # 29 tests: auth, products, uploads, checkout, inventory, Xerin adapter, webhooks
cd frontend && npm test            # cart logic unit tests
cd frontend && npm run build       # type-check + production build
```

The Xerin tests in `backend/tests/test_xerin.py` are **MOCK tests**. They patch HTTP and never contact Xerin.

## Connecting to Xerin

1. In Xerin, go to **Integrations → Custom store**, enter your site URL and copy the API key and secret. The
   secret is shown only once.
2. In `.env`, set `XERIN_BASE_URL=https://api.xerinmarketplace.com/api-hub/v1/integrations`, `XERIN_API_KEY=...`
   and `XERIN_API_SECRET=...`. If uploaded images should be sent too, set `PUBLIC_MEDIA_BASE_URL` to the
   backend's public URL.
3. Restart the backend, open `/integration` and click **Ping Xerin (GET /ping)**. A pass marks the store as
   verified in Xerin.
4. Push products from Admin → Products (the sync icon), then use **Check pushed products' sync status**.
5. For webhooks, set `XERIN_WEBHOOK_SECRET` and register `https://<backend>/api/webhooks/xerin/` with
   `POST /webhooks` in the workspace.
6. Results are recorded as `LIVE_SANDBOX`. They are recorded as `LIVE_PRODUCTION` only when
   `XERIN_ENVIRONMENT=production` **and** `XERIN_ALLOW_PRODUCTION=true`. Only a real 2xx response is shown as
   `PASSED`.

## Configuration

All settings come from environment variables. See [.env.example](.env.example).

| Group | Variables |
|---|---|
| Django | `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS` |
| Database | `DATABASE_URL` (empty = SQLite), plus `POSTGRES_DB` / `POSTGRES_USER` / `POSTGRES_PASSWORD` for Docker |
| Admin seed | `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_EMAIL` |
| Xerin | `XERIN_BASE_URL`, `XERIN_API_KEY`, `XERIN_API_SECRET`, `XERIN_WEBHOOK_SECRET`, `XERIN_ENVIRONMENT`, `XERIN_ALLOW_PRODUCTION`, `XERIN_CURRENCY`, `PUBLIC_MEDIA_BASE_URL`, `XERIN_TIMEOUT` |
| Xerin partner OAuth (optional) | `XERIN_CLIENT_ID`, `XERIN_CLIENT_SECRET`, `XERIN_TOKEN_PATH` |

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
docs/                     architecture, API reference, Xerin integration, deployment
postman/                  Postman collection
```

For a guided tour, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Xerin verification status

| Operation | Status |
|---|---|
| Documentation | Official Universal Commerce API v1 docs received from Xerin |
| `GET /ping` (API key + secret) | Implemented per the docs and MOCK-tested. **Awaiting credentials** |
| `POST /products` upsert + Idempotency-Key | Implemented per the docs and MOCK-tested. **Awaiting credentials** |
| `GET /products/{external_id}` status | Implemented per the docs and MOCK-tested. **Awaiting credentials** |
| Bulk products, inventory, order events, webhook registration | Client methods or workspace. The docs don't show the bodies for inventory, order events and webhook registration |
| Webhook receiver | HMAC-SHA256 in `X-Xerin-Signature` per the docs, MOCK-tested |
| Verified against live Xerin | **None yet** (no credentials) |

## Known limitations

- Xerin: stock is not pushed automatically after checkout, and bulk sync and order-event reporting are not
  scheduled. They are available manually in the workspace. Uploaded images need `PUBLIC_MEDIA_BASE_URL` before
  they can be sent.
- There is no real payment provider. Online payment is a placeholder.
- Shoppers have no accounts (sign-up/login), so checkout is guest-only.
- The newsletter form shows a confirmation but doesn't store sign-ups, because there is no email provider.
- The delivery fee is fixed at zero, and there are no tax rules.
- Docker files are optional (for self-hosting) and were not run in the build environment.
