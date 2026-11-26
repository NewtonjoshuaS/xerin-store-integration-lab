"""Allowlist of Xerin endpoints the testing workspace may call.

STATUS: UNVERIFIED. The official documentation URLs supplied for this project
(https://api.xerinmarketplace.com/api-hub/v1 and /api/v1) returned HTTP 404 on
2026-11-26, so none of these paths, methods or payloads have been confirmed.
They are configurable starting points taken from the project brief. Update this
file (and set verified=True) only after checking the official Xerin docs.
"""
from django.conf import settings


def _p(key):
    return settings.XERIN[key]


def allowed_endpoints():
    return [
        {"key": "auth.token", "category": "auth", "method": "POST", "path": _p("TOKEN_PATH"),
         "description": "OAuth 2.0 token (client_credentials assumed)", "verified": False},
        {"key": "products.list", "category": "products", "method": "GET", "path": _p("PRODUCTS_PATH"),
         "description": "List products", "verified": False},
        {"key": "products.create", "category": "products", "method": "POST", "path": _p("PRODUCTS_PATH"),
         "description": "Create product", "verified": False},
        {"key": "products.detail", "category": "products", "method": "GET", "path": _p("PRODUCTS_PATH") + "/{id}",
         "description": "Get product by Xerin id", "verified": False},
        {"key": "products.update", "category": "products", "method": "PUT", "path": _p("PRODUCTS_PATH") + "/{id}",
         "description": "Update product", "verified": False},
        {"key": "products.delete", "category": "products", "method": "DELETE", "path": _p("PRODUCTS_PATH") + "/{id}",
         "description": "Delete/archive product", "verified": False},
        {"key": "customers.list", "category": "customers", "method": "GET", "path": "/customers",
         "description": "List customers", "verified": False},
        {"key": "orders.list", "category": "orders", "method": "GET", "path": "/orders",
         "description": "List orders", "verified": False},
        {"key": "orders.create", "category": "orders", "method": "POST", "path": "/orders",
         "description": "Submit order", "verified": False},
        {"key": "inventory.list", "category": "inventory", "method": "GET", "path": "/inventory",
         "description": "List inventory", "verified": False},
    ]


def match_allowed(method, path):
    """Return the allowlist entry for (method, path) or None. `{id}` segments match one path segment."""
    method = method.upper()
    path = "/" + path.strip().lstrip("/").split("?")[0]
    if ".." in path or "://" in path:
        return None
    for e in allowed_endpoints():
        if e["method"] != method:
            continue
        a, b = e["path"].strip("/").split("/"), path.strip("/").split("/")
        if len(a) == len(b) and all(x == "{id}" and y or x == y for x, y in zip(a, b)):
            return e
    return None
