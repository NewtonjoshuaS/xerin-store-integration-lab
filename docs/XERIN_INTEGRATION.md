# Xerin Market integration: design and verification status

## Source

The adapter follows the official **Xerin Universal Commerce API v1** developer documentation, which a Xerin
developer supplied directly. The two public doc URLs in the original brief had returned HTTP 404.

* **Base URL:** `https://api.xerinmarketplace.com/api-hub/v1/integrations`
* **Onboarding:** in Xerin, go to Integrations → Custom store and enter the site URL. Xerin issues an API key and
  a secret. The secret is **shown once**.
* **Verification:** call `GET /ping` with the credentials. A successful ping marks the store as verified in Xerin.

**Live status:** no live call has been made yet, because no credentials were available when this was built. All
behaviour is covered by MOCK tests that simulate HTTP.

## Authentication

Every request carries these headers:

| Header | Value |
|---|---|
| `X-API-Key` | Public API key (`XERIN_API_KEY`) |
| `X-API-Secret` | API secret (`XERIN_API_SECRET`), **server-side only** |

OAuth 2.0 client credentials are also accepted for partner integrations. The token path is not given in the docs,
so `XERIN_TOKEN_PATH` (default `/oauth/token`) is an assumption, used only when API key + secret are absent. If the
secret leaks, disconnect the store in Xerin Integrations and register it again. The credentials rotate.

## Endpoints (all in the workspace allowlist)

| Method | Path | Scope | Used by |
|---|---|---|---|
| GET | `/ping` | | **Ping Xerin** button, `/api/integration/test-connection/` |
| POST | `/products` | products:write | Product push (upsert by `external_id`, with `Idempotency-Key`) |
| POST | `/products/bulk` | products:write | `XerinClient.bulk_products` (≤100 items) |
| GET | `/products/{external_id}` | products:read | **Check sync status**, `/api/integration/products/status/` |
| PUT | `/products/{external_id}` | products:write | `XerinClient.update_product` (partial update) |
| PUT | `/inventory` | inventory:write | `XerinClient.set_inventory` |
| POST | `/inventory/bulk` | inventory:write | Workspace |
| POST | `/orders/events` | orders:write | Workspace (accepted, shipped, delivered, cancelled) |
| POST / GET | `/webhooks` | webhooks:write / read | Workspace (register / list) |
| DELETE | `/webhooks/{id}` | webhooks:write | Workspace |
| GET | `/webhooks/{id}/deliveries` | webhooks:read | Workspace |

Xerin has **no "list all products" endpoint**. Retrieval is per product by `external_id`.

## Product mapping (local → Xerin schema)

| Xerin field | Local source |
|---|---|
| `external_id` (required) | Local product primary key (string) |
| `name` (required, ≤255) | `Product.name` |
| `price` (required, number) | `compare_at_price` when it is higher than `price` (the original price), otherwise `price` |
| `sale_price` | `price`, only when the product is discounted |
| `sku` (≤100) | `Product.sku` |
| `description` | `Product.description` |
| `currency` | `XERIN_CURRENCY` (default `TZS`) |
| `stock` | `Product.quantity` |
| `category` (≤160) | Category name |
| `images` (≤20 public URLs) | Image URLs. Uploaded files are included only when `PUBLIC_MEDIA_BASE_URL` is set. |

## Product sync flow

1. The admin saves a product. This is a local DB write that never depends on Xerin.
2. `XerinProductMapping` is created or marked `pending`.
3. The admin clicks the sync icon (Products table), which calls `POST /api/integration/products/{id}/push/`.
4. The config is checked. If something is missing, `NOT CONFIGURED` is recorded and nothing is sent.
5. `POST /products` is sent with `Idempotency-Key: product-{id}-{sha256(payload)}`. Retrying an unchanged
   product reuses the key, so Xerin returns the stored response. A changed product gets a new key.
6. On 2xx the mapping status becomes `synced` with `xerin_id = external_id`. Otherwise it becomes `failed`, and the
   documented error meaning is kept for retry.
7. The local product is never altered or deleted because of a sync failure.

## Errors (documented)

| Code | Meaning |
|---|---|
| 400 | Validation error (the detail lists the bad field) |
| 401 | Missing or invalid API key / secret |
| 403 | Credential valid but missing the required scope |
| 404 | Product or webhook not found (external_id not synced yet) |
| 422 | `product_rejected`: payload valid but failed store rules |
| 429 | Rate limited: back off and retry with the same Idempotency-Key |

## Webhooks

* **Receiver:** `POST /api/webhooks/xerin/`. Register its public URL in Xerin with `POST /webhooks`.
* **Signature:** hex HMAC-SHA256 of the raw body using `XERIN_WEBHOOK_SECRET`, sent in `X-Xerin-Signature`. The
  comparison is constant-time, and a `sha256=` prefix is tolerated. When the secret is unset, requests are
  rejected (503).
* **Payload:** `{"type": "order.created", "data": {...}}`.
* **De-duplication:** the docs name no event id field. The receiver uses `id`/`event_id` when present and
  otherwise a SHA-256 of the raw body.

## Still to confirm with Xerin

* The exact `PUT /inventory`, `/orders/events` and `POST /webhooks` request bodies. The docs list these endpoints
  but don't show their bodies, so the workspace samples are best guesses.
* The OAuth token path for partner integrations.
* Whether webhook events carry an id field.

## Result statuses

| Status | Meaning |
|---|---|
| PASSED | Real HTTP 2xx from Xerin (or, in mode MOCK, the local check succeeded) |
| FAILED | Non-2xx, network error, timeout or auth failure |
| NOT CONFIGURED | Required environment variables missing; nothing was sent |
| PENDING | Not yet run |

Modes are `MOCK` (never contacts Xerin), `LIVE_SANDBOX` and `LIVE_PRODUCTION`. The overview counts live modes only.
`XERIN_ENVIRONMENT=production` is refused unless `XERIN_ALLOW_PRODUCTION=true`.
