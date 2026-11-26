"""Server-side Xerin Market API client.

* Credentials are read from environment variables only and never returned to the browser.
* Every call is timed and stored in ApiTestResult with secrets redacted.
* Auth flow (OAuth 2.0 client_credentials + refresh_token) is an UNVERIFIED assumption
  because the official documentation could not be retrieved. See docs/XERIN_INTEGRATION.md.
"""
import json
import time

import requests
from django.conf import settings
from django.core.cache import cache

from ..models import ApiTestResult

SENSITIVE_KEYS = {"authorization", "client_secret", "access_token", "refresh_token", "password", "secret",
                  "token", "api_key", "x-api-key", "cookie", "set-cookie"}
REDACTED = "***REDACTED***"
TOKEN_CACHE_KEY = "xerin:access_token"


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

    def config_status(self):
        c = self.cfg
        return {
            "base_url_set": bool(c["BASE_URL"]),
            "base_url": c["BASE_URL"] or None,
            "environment": c["ENVIRONMENT"],
            "production_allowed": c["ALLOW_PRODUCTION"],
            "client_credentials_set": bool(c["CLIENT_ID"] and c["CLIENT_SECRET"]),
            "static_access_token_set": bool(c["ACCESS_TOKEN"]),
            "refresh_token_set": bool(c["REFRESH_TOKEN"]),
            "webhook_secret_set": bool(c["WEBHOOK_SECRET"]),
            "token_path": c["TOKEN_PATH"],
            "documentation_verified": False,
        }

    def ensure_configured(self):
        if not self.cfg["BASE_URL"]:
            raise XerinNotConfigured("XERIN_BASE_URL is not set.")
        if self.cfg["ENVIRONMENT"] == "production" and not self.cfg["ALLOW_PRODUCTION"]:
            raise XerinNotConfigured("Production environment requires XERIN_ALLOW_PRODUCTION=true.")
        if not (self.cfg["ACCESS_TOKEN"] or (self.cfg["CLIENT_ID"] and self.cfg["CLIENT_SECRET"])):
            raise XerinNotConfigured("Set XERIN_ACCESS_TOKEN or XERIN_CLIENT_ID + XERIN_CLIENT_SECRET.")

    # ---- low level ----------------------------------------------------
    def _send(self, method, path, *, json_body=None, data=None, headers=None, name, category, auth=True):
        """Perform one HTTP call and log it. Returns (ApiTestResult, requests.Response|None)."""
        url = self.cfg["BASE_URL"] + "/" + path.lstrip("/")
        hdrs = {"Accept": "application/json", **(headers or {})}
        log = dict(name=name, category=category, mode=self.mode, method=method.upper(), endpoint=path,
                   request_payload=redact(json_body if json_body is not None else data),
                   request_headers=redact(hdrs))
        try:
            self.ensure_configured()
            if auth:
                hdrs["Authorization"] = f"Bearer {self.get_access_token()}"
                log["request_headers"] = redact(hdrs)
        except XerinNotConfigured as e:
            return ApiTestResult.objects.create(**log, result=ApiTestResult.Result.NOT_CONFIGURED, error=str(e)), None
        except Exception as e:  # token acquisition failure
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
            error="" if ok else f"HTTP {resp.status_code}",
        )
        return result, resp

    # ---- authentication ----------------------------------------------
    def get_access_token(self, force=False):
        if self.cfg["ACCESS_TOKEN"] and not (self.cfg["CLIENT_ID"] and self.cfg["CLIENT_SECRET"]):
            return self.cfg["ACCESS_TOKEN"]
        if not force:
            cached = cache.get(self.token_cache_key)
            if cached:
                return cached
        return self.authenticate()["access_token"]

    def authenticate(self):
        """UNVERIFIED: assumes RFC 6749 client_credentials at TOKEN_PATH (from the project brief)."""
        self.ensure_configured()
        if not (self.cfg["CLIENT_ID"] and self.cfg["CLIENT_SECRET"]):
            raise XerinNotConfigured("Client credentials not set; using static access token only.")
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

    # ---- high level operations -----------------------------------------
    def test_connection(self):
        """Authenticate (if client credentials exist) then call the products list endpoint."""
        try:
            self.ensure_configured()
        except XerinNotConfigured as e:
            return ApiTestResult.objects.create(
                name="Connection test", category="auth", mode=self.mode, method="GET",
                endpoint=self.cfg["PRODUCTS_PATH"], result=ApiTestResult.Result.NOT_CONFIGURED, error=str(e))
        cache.delete(self.token_cache_key)
        result, _ = self._send("GET", self.cfg["PRODUCTS_PATH"], name="Connection test", category="auth")
        return result

    def list_products(self):
        return self._send("GET", self.cfg["PRODUCTS_PATH"], name="Retrieve products", category="products")

    def create_product(self, payload):
        return self._send("POST", self.cfg["PRODUCTS_PATH"], json_body=payload, name="Create product",
                          category="products")

    def update_product(self, xerin_id, payload):
        return self._send("PUT", f"{self.cfg['PRODUCTS_PATH']}/{xerin_id}", json_body=payload,
                          name="Update product", category="products")

    def raw(self, method, path, body=None, headers=None):
        return self._send(method, path, json_body=body, headers=headers, name="Workspace request",
                          category="workspace")
