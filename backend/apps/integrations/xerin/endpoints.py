"""Allowlist of Xerin endpoints the testing workspace may call.

Source: the official Xerin "Universal Commerce API v1" developer docs. All paths are relative to
XERIN_BASE_URL (https://api.xerinmarketplace.com/api-hub/v1/integrations).

`documented=True` means the endpoint appears in the official docs. It does NOT mean a live call
has succeeded; live results are tracked separately in ApiTestResult.
"""


def _e(key, category, method, path, description, scope=None):
    return {"key": key, "category": category, "method": method, "path": path, "description": description,
            "scope": scope, "documented": True, "verified": True}


ENDPOINTS = [
    _e("ping", "auth", "GET", "/ping", "Credential & connectivity check (marks store verified)"),
    _e("products.upsert", "products", "POST", "/products", "Create or update a product (upsert by external_id)",
       "products:write"),
    _e("products.bulk", "products", "POST", "/products/bulk", "Push up to 100 products, per-item results",
       "products:write"),
    _e("products.detail", "products", "GET", "/products/{id}", "Check sync status of one product", "products:read"),
    _e("products.update", "products", "PUT", "/products/{id}", "Partial update (only fields sent)",
       "products:write"),
    _e("inventory.set", "inventory", "PUT", "/inventory", "Set stock quantity for one product", "inventory:write"),
    _e("inventory.bulk", "inventory", "POST", "/inventory/bulk", "Set stock for up to 100 products",
       "inventory:write"),
    _e("orders.events", "orders", "POST", "/orders/events",
       "Report an order event (accepted, shipped, delivered, cancelled)", "orders:write"),
    _e("webhooks.create", "webhooks", "POST", "/webhooks", "Register an endpoint to receive order events",
       "webhooks:write"),
    _e("webhooks.list", "webhooks", "GET", "/webhooks", "List registered webhooks", "webhooks:read"),
    _e("webhooks.delete", "webhooks", "DELETE", "/webhooks/{id}", "Remove a webhook", "webhooks:write"),
    _e("webhooks.deliveries", "webhooks", "GET", "/webhooks/{id}/deliveries",
       "Delivery log with response codes and latency", "webhooks:read"),
]


def allowed_endpoints():
    return ENDPOINTS


def match_allowed(method, path):
    """Return the allowlist entry for (method, path) or None. `{id}` segments match one path segment."""
    method = method.upper()
    path = "/" + path.strip().lstrip("/").split("?")[0]
    if ".." in path or "://" in path or "\\" in path:
        return None
    for e in ENDPOINTS:
        if e["method"] != method:
            continue
        a, b = e["path"].strip("/").split("/"), path.strip("/").split("/")
        if len(a) == len(b) and all((x == "{id}" and bool(y)) or x == y for x, y in zip(a, b)):
            return e
    return None
