"""MOCK TEST suite: exercises the local integration code with simulated HTTP responses.

These results are stored with mode=MOCK. They prove our adapter logic works; they do
NOT prove anything about the real Xerin API.
"""
import json
import time
from unittest import mock

from django.conf import settings
from django.core.cache import cache

from .models import ApiTestResult
from .webhooks import compute_signature, verify_signature
from .xerin.client import XerinClient, redact


class FakeResp:
    def __init__(self, status, body):
        self.status_code, self._body = status, body
        self.text, self.headers = json.dumps(body), {"Content-Type": "application/json"}

    def json(self):
        return self._body


MOCK_CFG = {**settings.XERIN, "BASE_URL": "https://mock.xerin.invalid", "API_KEY": "mock-key",
            "API_SECRET": "mock-secret", "CLIENT_ID": "", "CLIENT_SECRET": "", "ENVIRONMENT": "sandbox"}


def _record(name, category, passed, detail, start):
    return ApiTestResult.objects.create(
        name=f"[MOCK] {name}", category=category, mode=ApiTestResult.Mode.MOCK, method="-", endpoint="(simulated)",
        result=ApiTestResult.Result.PASSED if passed else ApiTestResult.Result.FAILED,
        response_body=detail, error="" if passed else detail, duration_ms=int((time.perf_counter() - start) * 1000),
    )


class MockModeClient(XerinClient):
    token_cache_key = "xerin:mock_access_token"
    """Logs its simulated requests with mode=MOCK so they never count as live Xerin traffic."""

    @property
    def mode(self):
        return ApiTestResult.Mode.MOCK


def _quiet_client():
    return MockModeClient(MOCK_CFG)


def run_mock_suite():
    results = []

    def case(name, category, fn):
        start = time.perf_counter()
        cache.delete(MockModeClient.token_cache_key)
        try:
            ok, detail = fn()
        except Exception as e:  # noqa: BLE001
            ok, detail = False, f"{type(e).__name__}: {e}"
        cache.delete(MockModeClient.token_cache_key)
        results.append(_record(name, category, ok, detail, start))

    def ping_ok():
        with mock.patch("requests.request", return_value=FakeResp(200, {"ok": True})) as m:
            res = _quiet_client().ping()
        h = m.call_args.kwargs["headers"]
        ok = (res.result == "PASSED" and m.call_args.args[1].endswith("/ping")
              and h["X-API-Key"] == "mock-key" and h["X-API-Secret"] == "mock-secret")
        return ok, "GET /ping sent with X-API-Key / X-API-Secret headers; 200 recorded as PASSED."

    def ping_401():
        with mock.patch("requests.request", return_value=FakeResp(401, {"detail": "invalid key"})):
            res = _quiet_client().ping()
        return res.result == "FAILED" and "401" in res.error, f"HTTP 401 reported as failure: {res.error}"

    def product_upsert():
        payload = {"external_id": "1", "name": "Test", "price": 1000}
        with mock.patch("requests.request", return_value=FakeResp(200, {"status": "synced"})) as m:
            res, _ = _quiet_client().upsert_product(payload, idempotency_key="k-1")
        ok = (res.result == "PASSED" and m.call_args.args[0] == "POST"
              and m.call_args.kwargs["headers"]["Idempotency-Key"] == "k-1")
        return ok, "POST /products upsert sent with Idempotency-Key."

    def redaction():
        r = redact({"X-API-Secret": "s", "X-API-Key": "k", "nested": {"access_token": "t"}, "name": "ok"})
        ok = (r["X-API-Secret"] == r["X-API-Key"] == r["nested"]["access_token"] == "***REDACTED***"
              and r["name"] == "ok")
        return ok, "Secrets are redacted before logging."

    def webhook_sig():
        body = b'{"id":"evt_1"}'
        good = verify_signature("k", body, compute_signature("k", body))
        bad = verify_signature("k", body, "deadbeef")
        return good and not bad, "Valid HMAC accepted, invalid HMAC rejected."

    case("Ping with API key headers", "auth", ping_ok)
    case("Invalid credentials handling", "auth", ping_401)
    case("Product upsert flow", "products", product_upsert)
    case("Secret redaction", "auth", redaction)
    case("Webhook signature verification", "webhooks", webhook_sig)
    return results
