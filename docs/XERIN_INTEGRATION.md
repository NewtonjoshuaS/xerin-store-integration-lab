# Xerin Market integration — design and verification status

## Documentation status (checked 2026-11-26)

| URL supplied in the brief | Result |
|---|---|
| `https://api.xerinmarketplace.com/api-hub/v1` | HTTP 404 Not Found |
| `https://api.xerinmarketplace.com/api/v1` | HTTP 404 Not Found |

Neither page could be read, so **no Xerin endpoint, auth flow, schema, pagination rule, rate limit or webhook
signing scheme has been verified**. Everything below is a configurable adapter built from the examples in the
project brief (`POST /oauth/token`, `GET /products`). No result in this project claims a live Xerin call worked
unless the real Xerin server returned a 2xx response.

## Architecture

```
Browser ──> Django /api/integration/*  (staff only)
                 │
                 ├─ apps/integrations/xerin/client.py     XerinClient: auth, HTTP, timing, redaction, logging
                 ├─ apps/integrations/xerin/endpoints.py  Allowlist for the API workspace (no free proxy)
                 ├─ apps/integrations/sync.py             Local-first product sync + mapping table
                 ├─ apps/integrations/webhooks.py         Signed webhook receiver with de-duplication
                 └─ apps/integrations/mock_suite.py       MOCK tests (simulated HTTP, mode=MOCK)
```

* Credentials live only in server environment variables. `/api/integration/status/` returns booleans
  ("is it set?"), never values.
* Every outbound request is stored in `ApiTestResult` with secret fields redacted
  (`authorization`, `client_secret`, `access_token`, `refresh_token`, `password`, `token`, `api_key`, cookies).
* `XERIN_ENVIRONMENT=production` is refused unless `XERIN_ALLOW_PRODUCTION=true`.

## Result statuses

| Status | Meaning |
|---|---|
| PASSED | Real HTTP 2xx from the configured Xerin server (or, in mode MOCK, the local check succeeded) |
| FAILED | Non-2xx, network error, timeout or auth failure |
| NOT CONFIGURED | Required environment variables missing; nothing was sent |
| PENDING | Not yet run |
| UNSUPPORTED | Reserved for operations confirmed unsupported by Xerin docs |

Modes: `MOCK` (never contacts Xerin), `LIVE_SANDBOX`, `LIVE_PRODUCTION`. The overview cards count live modes only.

## Assumptions to confirm against the official docs

| Area | Current assumption | Where to change |
|---|---|---|
| Base URL | `XERIN_BASE_URL` env var (no default) | `.env` |
| Auth | OAuth 2.0 `client_credentials`, form-encoded, at `XERIN_TOKEN_PATH` (default `/oauth/token`); or a static `XERIN_ACCESS_TOKEN` sent as `Bearer` | `client.py#authenticate` |
| Token expiry | `expires_in` honoured; cached until 60 s before expiry; re-fetched on demand | `client.py` |
| Refresh token | Env var accepted but refresh grant **not implemented** until the flow is documented | `client.py` |
| Products | `GET/POST {PRODUCTS_PATH}`, `GET/PUT/DELETE {PRODUCTS_PATH}/{id}` | `endpoints.py`, `.env` |
| Product payload | `sku, name, description, price, compare_at_price, currency, quantity, category, status, images, external_reference` | `sync.py#product_payload` |
| External id | First of `id`, `product_id`, `uuid` (or nested under `data`) | `sync.py#extract_id` |
| Customers / orders / inventory | `/customers`, `/orders`, `/inventory` listed in the workspace allowlist only; no automated sync yet | `endpoints.py` |
| Webhooks | Hex HMAC-SHA256 of raw body with `XERIN_WEBHOOK_SECRET`, header `XERIN_WEBHOOK_SIGNATURE_HEADER` (optional `sha256=` prefix); event id from `id`/`event_id` | `webhooks.py` |

When an item is confirmed, update the code and set `"verified": True` in `endpoints.py`.

## Product sync flow

1. Admin saves a product → local DB write (always succeeds independently of Xerin).
2. `XerinProductMapping` is created/marked `pending`.
3. Admin clicks the sync icon (Products table) → `POST /api/integration/products/{id}/push/`.
4. Config check → `NOT CONFIGURED` recorded if missing; nothing sent.
5. Create (`POST`) when no Xerin id is stored, otherwise update (`PUT`).
6. Returned id saved; status → `synced` / `failed`; error kept for retry.
7. The local product is never altered or deleted because of a sync failure.

Order submissions will use `XerinOrderMapping.idempotency_key` (unique) to prevent duplicate remote orders once
the order endpoint is confirmed.
