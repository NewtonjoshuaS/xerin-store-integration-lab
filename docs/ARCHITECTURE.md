# Architecture

This page explains how the Xerin Store Integration Lab is put together. Read it before you change code. For the
Xerin-specific design, see [XERIN_INTEGRATION.md](XERIN_INTEGRATION.md).

## The big picture

The project has three parts.

* **A single-vendor online store** that works on its own, with its own database, products, cart and orders.
* **An admin dashboard** where staff run the store.
* **A Xerin integration layer** where staff push products to Xerin Market and test the Xerin API.

The store never depends on Xerin. If Xerin is down or not configured, customers can still shop and staff can still
manage products. Xerin is reached only from the Django server, never from the browser.

```mermaid
flowchart LR
    subgraph Browser["Browser (React SPA)"]
        S["Storefront /"]
        A["Admin /admin"]
        I["Integration /integration"]
    end

    subgraph Django["Django + DRF  (/api)"]
        AC["accounts<br/>token login"]
        CA["catalog<br/>products, categories, settings"]
        OR["orders<br/>checkout, orders, customers, stats"]
        IN["integrations<br/>Xerin client, sync, webhooks, logs"]
    end

    DB[("PostgreSQL<br/>(SQLite in dev)")]
    MEDIA[("Media files<br/>product images")]
    X["Xerin Universal Commerce API v1"]

    S -->|public endpoints| CA
    S -->|checkout| OR
    A -->|Token auth, staff only| AC & CA & OR
    I -->|Token auth, staff only| IN
    AC & CA & OR & IN --> DB
    CA --> MEDIA
    IN -->|"X-API-Key / X-API-Secret<br/>(server-side only)"| X
    X -->|"signed webhooks<br/>X-Xerin-Signature"| IN
```

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript 5, Vite 6, Tailwind CSS 4, React Router 6, TanStack Query 5, Axios, lucide-react |
| Backend | Python 3.12, Django 5.1, Django REST Framework 3.15, django-cors-headers, Pillow, requests |
| Database | PostgreSQL 16 (production / Docker), or SQLite when `DATABASE_URL` is unset |
| Hosting | Vercel (SPA), Render (Gunicorn + WhiteNoise for `/static`), Supabase (PostgreSQL, optional Storage for media). Optional Docker/Nginx for self-hosting |
| Tests | pytest + pytest-django (backend), Vitest (frontend) |

## Repository layout

```
backend/
  config/                 settings.py (all config from env vars), urls.py, exceptions.py (safe errors)
  apps/
    accounts/             login / logout / me with DRF TokenAuthentication
    catalog/              Category, Product, ProductImage, StoreSettings, public + admin product APIs,
                          management command seed_store
    orders/               Customer, Order, OrderItem, checkout, order lookup, admin orders/customers/stats
    integrations/
      xerin/client.py     XerinClient: auth headers, HTTP, timing, secret redaction, result logging
      xerin/endpoints.py  allowlist of documented Xerin endpoints (the workspace can call nothing else)
      sync.py             local-first product sync, schema mapping, idempotency keys
      webhooks.py         HMAC-verified webhook receiver with de-duplication
      mock_suite.py       MOCK checks that simulate HTTP and never contact Xerin
      models.py           mappings, ApiTestResult (request log), WebhookEvent
  tests/                  pytest suite (store + Xerin adapter)
frontend/src/
  pages/store/            Home, Shop, ProductDetail, Cart, Checkout, OrderConfirmation
  pages/admin/            Login, Dashboard, Products, ProductForm, Orders, OrderDetail, Customers, Settings
  pages/integration/      Overview, Workspace, History
  layouts/                StoreLayout, AdminLayout
  contexts/               Cart (localStorage), Auth (token), Toast
  services/api.ts         Axios instance, token header, error messages
  components/ hooks/ lib/ types/
docker/                   backend.Dockerfile, web.Dockerfile, nginx.conf
docs/                     this folder
postman/                  Postman collection for every endpoint
```

## Data model

```mermaid
erDiagram
    Category ||--o{ Product : groups
    Product ||--o{ ProductImage : has
    Customer ||--o{ Order : places
    Order ||--|{ OrderItem : contains
    Product |o--o{ OrderItem : "snapshot of"
    Product ||--o| XerinProductMapping : "synced as"
    Order ||--o| XerinOrderMapping : "reserved for"
    Customer ||--o| XerinCustomerMapping : "reserved for"

    Product {
        string sku UK
        string name
        string slug UK
        decimal price
        decimal compare_at_price
        int quantity
        string status "draft | published | archived"
        json specifications
        bool is_featured
        bool is_bestseller
    }
    Order {
        string number UK "XL-YYMMDD-XXXXXX"
        string status "pending | confirmed | shipped | completed | cancelled"
        string payment_method "cod | online_placeholder"
        string payment_status "unpaid | awaiting_provider | paid"
        decimal subtotal
        decimal total
    }
    OrderItem {
        string product_name
        string sku
        decimal unit_price
        int quantity
        decimal line_total
    }
    XerinProductMapping {
        string xerin_id "= external_id"
        string status "pending | synced | failed | not_configured"
        string last_error
        datetime last_synced_at
    }
```

Other tables:

* `StoreSettings` holds a single row (pk=1) with the store name, logo, contact details and currency.
* `ApiTestResult` logs every Xerin request with its mode, method, endpoint, redacted headers and body, HTTP
  status, duration and result.
* `WebhookEvent` stores each received Xerin webhook. Its unique `event_id` is what de-duplicates deliveries.

`OrderItem` copies the product name, SKU, price and image at the time of purchase. Later product edits or deletes
never change past orders.

## Key flows

### Checkout (no overselling)

```mermaid
sequenceDiagram
    participant B as Browser
    participant API as POST /api/checkout/
    participant DB as Database
    B->>API: customer details + items [{product_id, quantity}]
    API->>DB: BEGIN; SELECT products ... FOR UPDATE
    alt any item unpublished or out of stock
        API-->>B: 400 with the reason (nothing saved)
    else all items available
        API->>DB: create/update Customer, create Order + OrderItems
        API->>DB: decrement Product.quantity; COMMIT
        API-->>B: 201 order (number, totals, items)
    end
```

* Prices come from the database, never from the browser.
* Row locks stop two shoppers from buying the last unit at the same time.
* Online payment is a labelled placeholder. Orders are never marked `paid` without a real payment provider.

### Pushing a product to Xerin

```mermaid
sequenceDiagram
    participant Admin
    participant API as Django
    participant X as Xerin
    Admin->>API: save product (always stored locally first)
    API->>API: mapping status = pending
    Admin->>API: POST /api/integration/products/{id}/push/
    API->>API: config check (key, secret, environment)
    alt not configured
        API-->>Admin: NOT CONFIGURED (nothing sent)
    else configured
        API->>X: POST /products + Idempotency-Key
        X-->>API: 2xx / 4xx / 5xx
        API->>API: log ApiTestResult (secrets redacted), update mapping
        API-->>Admin: synced or failed + error message
    end
```

A failed push never changes or deletes the local product. The admin can retry it, and the idempotency key
prevents duplicates.

## Security model

| Concern | How it is handled |
|---|---|
| Admin access | DRF token auth. Admin and integration endpoints require `is_staff` (`IsAdminUser`) |
| Passwords | Django's password hashing. Nothing is stored in plaintext |
| Brute force | Login throttled to 10/min. Global anon 300/min, user 1000/min |
| Xerin secrets | Read from env vars only. The status API returns booleans ("is it set?"), never values |
| Logs | `authorization`, `x-api-key`, `x-api-secret`, tokens, passwords and cookies are redacted before saving |
| Open proxy | The workspace can call only allowlisted Xerin paths, and callers cannot override auth headers |
| Production safety | `XERIN_ENVIRONMENT=production` is refused unless `XERIN_ALLOW_PRODUCTION=true` |
| Webhooks | HMAC-SHA256 checked in constant time. Rejected when no secret is set |
| Uploads | Image type, size (5 MB) and Pillow decode checks |
| Errors | A custom exception handler returns safe messages, never stack traces |
| CORS | Only the origins listed in `CORS_ALLOWED_ORIGINS` are allowed |

## Testing approach

* **Backend:** `pytest` runs the auth, product CRUD, upload validation, checkout, inventory, order lookup and
  stats tests, plus the Xerin adapter tests. The adapter tests patch `requests.request`, so **no test contacts
  Xerin**.
* **Frontend:** Vitest covers the cart logic, and `npm run build` type-checks everything.
* **MOCK suite (in the UI):** `/integration` → *Run MOCK adapter suite*. Results are labelled `MOCK` and never
  count as live traffic.

A Xerin feature counts as verified only when a **live** request returned 2xx.
