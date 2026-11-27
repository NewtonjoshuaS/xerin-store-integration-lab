# REST API reference

* **Base URL:** `http://localhost:8000/api` in development. Deployed, it is `https://<your-backend>/api`.
* **Format:** JSON (image uploads use `multipart/form-data`).
* **Postman:** every endpoint below is in [`postman/xerin-store-lab.postman_collection.json`](../postman/xerin-store-lab.postman_collection.json).

## Conventions

| Topic | Rule |
|---|---|
| Auth | `Authorization: Token <token>` from `POST /auth/login/`. 🔒 marks endpoints that require a **staff** user |
| Pagination | Lists return `{count, next, previous, results}`, 24 per page, `?page=2` (integration history: 25) |
| Errors | `{"detail": "..."}` or field errors such as `{"email": ["Enter a valid email address."]}`. No stack traces |
| Throttling | Anonymous 300/min, authenticated 1000/min, login 10/min. Over the limit returns `429` |
| Money | Decimal strings, for example `"320000.00"`. Currency comes from store settings (default `TZS`) |

## Auth

| Method | Path | Description |
|---|---|---|
| POST | `/auth/login/` | Body `{username, password}` → `{token, user}` |
| POST | `/auth/logout/` | 🔒 Deletes the current token |
| GET | `/auth/me/` | 🔒 Current user |

```bash
curl -X POST http://localhost:8000/api/auth/login/ \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"ChangeMe-Admin-2026"}'
```

## Storefront (public)

| Method | Path | Description |
|---|---|---|
| GET | `/settings/` | Store name, logo, contact details, currency |
| GET | `/categories/` | All categories (not paginated) |
| GET | `/products/` | Published products. Filters below |
| GET | `/products/{slug}/` | Product detail with images and specifications |
| GET | `/products/{slug}/related/` | Products from the same category |
| POST | `/checkout/` | Create an order (see below) |
| GET | `/orders/{number}/?email=...` | Order confirmation lookup. The email must match the order |

**Product filters:**

| Parameter | Effect |
|---|---|
| `search` | Matches name, description or SKU |
| `category` | Category slug |
| `min_price`, `max_price` | Price range |
| `featured=true`, `bestseller=true` | Flags |
| `ordering` | `price`, `-price`, `newest` or `name` |
| `limit` | Cap the number of results (used by homepage sections) |

**Checkout body:**

```json
{
  "full_name": "Asha Juma",
  "email": "asha@example.com",
  "phone": "+255712345678",
  "address": "Plot 12, Msasani",
  "region": "Dar es Salaam",
  "district": "Kinondoni",
  "instructions": "",
  "payment_method": "cod",
  "items": [{ "product_id": 1, "quantity": 2 }]
}
```

* `payment_method` is `cod` or `online_placeholder`. The placeholder never marks an order paid.
* The server takes prices from the database and locks stock rows.
* It returns `400` when a product is unavailable or the quantity exceeds stock.

## Admin 🔒

| Method | Path | Description |
|---|---|---|
| GET | `/admin/stats/` | Sales, order, product and customer totals, a 14-day sales series, recent orders |
| GET / POST | `/admin/products/` | List (`?status=draft\|published\|archived`, plus the product filters) / create |
| GET / PUT / PATCH / DELETE | `/admin/products/{id}/` | Read / update / delete. Saving marks the Xerin mapping `pending` |
| POST | `/admin/products/{id}/images/` | Upload an image (multipart field `image`, max 5 MB) |
| DELETE | `/admin/products/{id}/images/{image_id}/` | Remove an image |
| GET / POST | `/admin/categories/` | List / create categories |
| GET / PUT / PATCH / DELETE | `/admin/categories/{id}/` | Manage a category |
| GET | `/admin/orders/` | Filters: `status`, `search` (number, name, email, phone), `date_from`, `date_to` (YYYY-MM-DD) |
| GET / PATCH | `/admin/orders/{id}/` | Order detail / update `status` |
| GET | `/admin/customers/` | Customers with order count and total spent (`?search=`) |
| GET | `/admin/customers/{id}/` | Customer with order history |
| GET / PUT / PATCH | `/admin/settings/` | Store settings (multipart for the logo) |

## Xerin integration 🔒

All of these run on the server. The browser never sees the Xerin credentials.

| Method | Path | Description |
|---|---|---|
| GET | `/integration/status/` | Which settings are configured (true/false only), live request stats, webhook count |
| POST | `/integration/test-connection/` | `GET /ping` against Xerin with the configured key and secret |
| POST | `/integration/products/{id}/push/` | Upsert one local product to Xerin (`POST /products` + Idempotency-Key) |
| POST | `/integration/products/status/` | `GET /products/{external_id}` for up to 20 pushed products (optional body `{product_ids: [..]}`) |
| GET | `/integration/endpoints/` | The allowlisted Xerin endpoints (documented ones only) |
| POST | `/integration/request/` | Workspace: send `{method, path, headers, body}` to an **allowlisted** Xerin path |
| POST | `/integration/mock-suite/` | Run the MOCK checks (never contacts Xerin) |
| GET | `/integration/results/` | Request history. Filters: `result`, `mode`, `category`, `search` |
| GET | `/integration/webhooks/` | The last 50 received webhook events |

Every Xerin call returns an `ApiTestResult`:

```json
{
  "id": 12,
  "name": "Ping (credentials check)",
  "category": "auth",
  "mode": "LIVE_SANDBOX",
  "method": "GET",
  "endpoint": "/ping",
  "request_headers": { "X-API-Key": "***REDACTED***", "X-API-Secret": "***REDACTED***" },
  "http_status": 200,
  "duration_ms": 184,
  "response_body": "{ ... }",
  "result": "PASSED",
  "error": "",
  "created_at": "2026-11-27T09:30:00Z"
}
```

* `result` is one of `PASSED`, `FAILED`, `NOT CONFIGURED` or `PENDING`.
* `mode` is one of `MOCK`, `LIVE_SANDBOX` or `LIVE_PRODUCTION`.

## Webhook receiver (public, signed)

| Method | Path | Description |
|---|---|---|
| POST | `/webhooks/xerin/` | Receives Xerin events. Requires `X-Xerin-Signature` = hex HMAC-SHA256 of the raw body |

| Status | Meaning |
|---|---|
| `200 {"received": true}` | Accepted |
| `200 "Duplicate event ignored."` | A repeat delivery |
| `401` | Bad signature |
| `400` | Invalid JSON |
| `503` | `XERIN_WEBHOOK_SECRET` is not set |

To test it locally:

```bash
BODY='{"type":"order.created","data":{"order_id":"o1"}}'
SIG=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$XERIN_WEBHOOK_SECRET" | sed 's/^.* //')
curl -X POST http://localhost:8000/api/webhooks/xerin/ \
  -H "Content-Type: application/json" -H "X-Xerin-Signature: $SIG" -d "$BODY"
```
