# Xerin Store Integration Lab

An independent single-vendor online store (React + Django) with a separate, admin-only integration layer for
testing the **Xerin Market** external APIs.

> **Status of the Xerin integration:** the documentation URLs supplied for this project returned HTTP 404, so
> every Xerin endpoint, auth flow and payload is an **unverified, configurable assumption**. No live Xerin call
> has been made yet (no credentials). See [docs/XERIN_INTEGRATION.md](docs/XERIN_INTEGRATION.md).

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

**Xerin integration:** connection and auth test, product retrieval, product push (create, then update) with an
external-id mapping and retry, allowlisted API workspace (method, path, headers, body, then status, headers, body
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
cd backend && pytest -q            # 23 tests: auth, products, uploads, cart/checkout, inventory, Xerin adapter, webhooks
cd frontend && npm test            # cart logic unit tests
cd frontend && npm run build       # type-check + production build
```

Xerin tests in `backend/tests/test_xerin.py` are **MOCK tests**: they patch HTTP and never contact Xerin.

## Connecting to Xerin

1. Get the real API docs and sandbox credentials from Xerin.
2. Set `XERIN_BASE_URL` and either `XERIN_CLIENT_ID` + `XERIN_CLIENT_SECRET` or `XERIN_ACCESS_TOKEN` in `.env`.
   Adjust `XERIN_TOKEN_PATH` and `XERIN_PRODUCTS_PATH` if the docs differ.
3. Restart the backend, open `/integration`, and click **Test connection & auth**.
4. Results are recorded as `LIVE_SANDBOX`. Only a real 2xx response is shown as `PASSED`.
5. For production, set `XERIN_ENVIRONMENT=production` **and** `XERIN_ALLOW_PRODUCTION=true`.

## Environment variables

See [.env.example](.env.example). Key ones: `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS`,
`CORS_ALLOWED_ORIGINS`, `DATABASE_URL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `XERIN_BASE_URL`, `XERIN_CLIENT_ID`,
`XERIN_CLIENT_SECRET`, `XERIN_ACCESS_TOKEN`, `XERIN_REFRESH_TOKEN`, `XERIN_WEBHOOK_SECRET`, `XERIN_ENVIRONMENT`,
`XERIN_ALLOW_PRODUCTION`.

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
| Documentation access | Failed: both supplied URLs return 404 |
| Connection / OAuth token | Implemented and MOCK-tested; **awaiting credentials and docs** |
| Retrieve products | Implemented; **awaiting credentials and docs** |
| Create / update product | Implemented with id mapping; **awaiting credentials and docs** |
| Customers, orders, inventory | Workspace allowlist only; automated sync **awaiting docs** |
| Webhooks | HMAC receiver implemented; **signing scheme unverified** |
| Successfully verified against live Xerin | **None yet** |

## Known limitations / remaining work

- Xerin: refresh-token grant, customer/order/inventory sync jobs, delete/archive sync and image upload sync
  are waiting for the official docs.
- No real payment provider; online payment is a placeholder.
- Customer accounts (sign-up/login for shoppers) are not built; checkout is guest checkout.
- Newsletter form shows a confirmation but does not store sign-ups (no email provider).
- Delivery fee is fixed at zero; no tax rules.
- Docker files are provided but were not run in the build environment (Docker was not installed there).
