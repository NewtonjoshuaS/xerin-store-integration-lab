"""Server-side client for the Xerin Universal Commerce API v1.

Built from the official developer docs supplied by Xerin (see docs/XERIN_INTEGRATION.md):

* Base URL  https://api.xerinmarketplace.com/api-hub/v1/integrations
* Auth      X-API-Key + X-API-Secret headers on every request (primary), or OAuth 2.0
            client credentials for partner integrations (token path not documented).
* GET /ping verifies credentials and marks the store verified in Xerin.

Credentials are read from server environment variables only and never returned to the browser.
Every call is timed and stored in ApiTestResult with secrets redacted.
"""
import json
import time

import requests
from django.conf import settings
from django.core.cache import cache

from ..models import ApiTestResult

SENSITIVE_KEYS = {"authorization", "client_secret", "access_token", "refresh_token", "password", "secret",
                  "token", "api_key", "api_secret", "x-api-key", "x-api-secret", "cookie", "set-cookie"}
REDACTED = "***REDACTED***"
TOKEN_CACHE_KEY = "xerin:access_token"
# Headers a workspace caller may never set or override.
PROTECTED_HEADERS = {"authorization", "host", "cookie", "x-api-key", "x-api-secret"}


def redact(obj):
    if isinstance(obj, dict):
        return {k: (REDACTED if str(k).lower() in SENSITIVE_KEYS else redact(v)) for k, v in obj.items()}
    if isinstance(obj, list):
        return [redact(v) for v in obj]
    return obj


def redact_text(text, limit=20000):
    try:
        return json.dumps(redact(json.loads(text)), indent=2)[:limit]
    except (ValueError, TypeError):
        return (text or "")[:limit]


class XerinNotConfigured(Exception):
    pass


class XerinClient:
    token_cache_key = TOKEN_CACHE_KEY

    def __init__(self, cfg=None):
        self.cfg = cfg or settings.XERIN

    # ---- configuration -------------------------------------------------
    @property
    def mode(self):
        return (ApiTestResult.Mode.PRODUCTION if self.cfg["ENVIRONMENT"] == "production"
                else ApiTestResult.Mode.SANDBOX)

    @property
    def uses_api_key(self):
        return bool(self.cfg["API_KEY"] and self.cfg["API_SECRET"])

    @property
    def uses_oauth(self):
        return bool(self.cfg["CLIENT_ID"] and self.cfg["CLIENT_SECRET"])

    def config_status(self):
        c = self.cfg
        return {
            "base_url_set": bool(c["BASE_URL"]),
            "base_url": c["BASE_URL"] or None,
            "environment": c["ENVIRONMENT"],
            "production_allowed": c["ALLOW_PRODUCTION"],
            "api_key_set": bool(c["API_KEY"]),
            "api_secret_set": bool(c["API_SECRET"]),
            "client_credentials_set": self.uses_oauth,
            "auth_method": "api_key" if self.uses_api_key else ("oauth" if self.uses_oauth else None),
            "webhook_secret_set": bool(c["WEBHOOK_SECRET"]),
            "public_media_base_url_set": bool(c["PUBLIC_MEDIA_BASE_URL"]),
            "documentation_available": True,
        }

    def ensure_configured(self):
        if not self.cfg["BASE_URL"]:
            raise XerinNotConfigured("XERIN_BASE_URL is not set.")
        if self.cfg["ENVIRONMENT"] == "production" and not self.cfg["ALLOW_PRODUCTION"]:
            raise XerinNotConfigured("Production environment requires XERIN_ALLOW_PRODUCTION=true.")
        if not (self.uses_api_key or self.uses_oauth):
            raise XerinNotConfigured("Set XERIN_API_KEY + XERIN_API_SECRET (or partner XERIN_CLIENT_ID + "
                                     "XERIN_CLIENT_SECRET).")

    def _auth_headers(self):
        if self.uses_api_key:
            return {"X-API-Key": self.cfg["API_KEY"], "X-API-Secret": self.cfg["API_SECRET"]}
        return {"Authorization": f"Bearer {self.get_access_token()}"}

    # ---- low level ----------------------------------------------------
    def _send(self, method, path, *, json_body=None, data=None, headers=None, name, category, auth=True):
        """Perform one HTTP call and log it. Returns (ApiTestResult, requests.Response|None)."""
        url = self.cfg["BASE_URL"] + "/" + path.lstrip("/")
        hdrs = {"Accept": "application/json", **(headers or {})}
        if json_body is not None:
            hdrs.setdefault("Content-Type", "application/json")
        log = dict(name=name, category=category, mode=self.mode, method=method.upper(), endpoint=path,
                   request_payload=redact(json_body if json_body is not None else data),
                   request_headers=redact(hdrs))
        try:
            self.ensure_configured()
            if auth:
                hdrs.update(self._auth_headers())
                log["request_headers"] = redact(hdrs)
        except XerinNotConfigured as e:
            return ApiTestResult.objects.create(**log, result=ApiTestResult.Result.NOT_CONFIGURED, error=str(e)), None
        except Exception as e:  # OAuth token acquisition failure
            return ApiTestResult.objects.create(**log, result=ApiTestResult.Result.FAILED,
                                                error=f"Authentication failed: {e}"), None
        start = time.perf_counter()
        try:
            resp = requests.request(method.upper(), url, json=json_body, data=data, headers=hdrs,
                                    timeout=self.cfg["TIMEOUT"], allow_redirects=False)
        except requests.RequestException as e:
            return ApiTestResult.objects.create(**log, result=ApiTestResult.Result.FAILED,
                                                duration_ms=int((time.perf_counter() - start) * 1000),
                                                error=f"{type(e).__name__}: {e}"[:2000]), None
        ms = int((time.perf_counter() - start) * 1000)
        ok = 200 <= resp.status_code < 300
        result = ApiTestResult.objects.create(
            **log, http_status=resp.status_code, duration_ms=ms,
            response_headers=redact(dict(resp.headers)), response_body=redact_text(resp.text),
            result=ApiTestResult.Result.PASSED if ok else ApiTestResult.Result.FAILED,
            error="" if ok else describe_error(resp),
        )
        return result, resp

    # ---- OAuth (partner integrations only) ------------------------------
    def get_access_token(self, force=False):
        if not force:
            cached = cache.get(self.token_cache_key)
            if cached:
                return cached
        return self.authenticate()["access_token"]

    def authenticate(self):
        """OAuth 2.0 client_credentials. The docs say it is accepted but do not give the token path,
        so XERIN_TOKEN_PATH is a configurable assumption. Not needed with API key + secret."""
        self.ensure_configured()
        if not self.uses_oauth:
            raise XerinNotConfigured("Partner OAuth client credentials are not set.")
        body = {"grant_type": "client_credentials", "client_id": self.cfg["CLIENT_ID"],
                "client_secret": self.cfg["CLIENT_SECRET"]}
        result, resp = self._send("POST", self.cfg["TOKEN_PATH"], data=body, name="OAuth token request",
                                  category="auth", auth=False)
        if resp is None or result.result != ApiTestResult.Result.PASSED:
            raise RuntimeError(result.error or "token request failed")
        try:
            payload = resp.json()
            token = payload["access_token"]
        except (ValueError, KeyError):
            result.result, result.error = ApiTestResult.Result.FAILED, "Response did not contain access_token"
            result.save(update_fields=["result", "error"])
            raise RuntimeError(result.error)
        ttl = int(payload.get("expires_in", 3600))
        cache.set(self.token_cache_key, token, max(ttl - 60, 30))  # refresh a minute before expiry
        return {"access_token": token, "expires_in": ttl, "token_type": payload.get("token_type")}

    # ---- documented operations -------------------------------------------
    def ping(self):
        """GET /ping: credential and connectivity check. Success marks the store verified in Xerin."""
        cache.delete(self.token_cache_key)
        result, _ = self._send("GET", "/ping", name="Ping (credentials check)", category="auth")
        return result

    test_connection = ping

    def upsert_product(self, payload, idempotency_key=None):
        """POST /products: create or update, keyed by external_id."""
        headers = {"Idempotency-Key": idempotency_key} if idempotency_key else None
        return self._send("POST", "/products", json_body=payload, headers=headers, name="Push product (upsert)",
                          category="products")

    def bulk_products(self, items, idempotency_key=None):
        """POST /products/bulk: up to 100 products, per-item results."""
        if len(items) > 100:
            raise ValueError("Xerin accepts at most 100 products per bulk call.")
        headers = {"Idempotency-Key": idempotency_key} if idempotency_key else None
        return self._send("POST", "/products/bulk", json_body=items, headers=headers,
                          name=f"Bulk push ({len(items)} products)", category="products")

    def get_product(self, external_id):
        """GET /products/{external_id}: sync status of one product (404 = not synced yet)."""
        return self._send("GET", f"/products/{external_id}", name="Product sync status", category="products")

    def update_product(self, external_id, fields):
        """PUT /products/{external_id}: partial update, only the fields sent."""
        return self._send("PUT", f"/products/{external_id}", json_body=fields, name="Partial product update",
                          category="products")

    def set_inventory(self, external_id, stock):
        """PUT /inventory: set stock for one product. Body field names follow the product schema
        (external_id, stock); the docs do not show this body explicitly."""
        return self._send("PUT", "/inventory", json_body={"external_id": str(external_id), "stock": int(stock)},
                          name="Set inventory", category="inventory")

    def raw(self, method, path, body=None, headers=None):
        return self._send(method, path, json_body=body, headers=headers, name="Workspace request",
                          category="workspace")


def describe_error(resp):
    """Human-readable error using the documented Xerin status codes."""
    meaning = {
        400: "Validation error", 401: "Missing or invalid API key / secret",
        403: "Credential valid but missing the required scope", 404: "Not found (external_id not synced yet?)",
        422: "product_rejected: failed store rules", 429: "Rate limited: back off and retry",
    }.get(resp.status_code, "Request failed")
    detail = ""
    try:
        body = resp.json()
        if isinstance(body, dict):
            detail = body.get("detail") or body.get("message") or body.get("error") or ""
            if isinstance(detail, (dict, list)):
                detail = json.dumps(detail)[:500]
    except ValueError:
        pass
    return f"HTTP {resp.status_code}: {meaning}" + (f" ({detail})" if detail else "")
