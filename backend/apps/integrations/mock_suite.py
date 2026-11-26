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


MOCK_CFG = {**settings.XERIN, "BASE_URL": "https://mock.xerin.invalid", "CLIENT_ID": "mock-id",
            "CLIENT_SECRET": "mock-secret", "ACCESS_TOKEN": "", "ENVIRONMENT": "sandbox"}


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

    def auth_ok():
        with mock.patch("requests.request", return_value=FakeResp(200, {"access_token": "abc", "expires_in": 3600})):
            tok = _quiet_client().authenticate()
        return tok["access_token"] == "abc", "Token parsed and cached from simulated OAuth response."

    def auth_fail():
        with mock.patch("requests.request", return_value=FakeResp(401, {"error": "invalid_client"})):
            try:
                _quiet_client().authenticate()
                return False, "Expected failure was not raised."
            except RuntimeError:
                return True, "HTTP 401 from token endpoint correctly reported as failure."

    def product_create():
        responses = [FakeResp(200, {"access_token": "abc", "expires_in": 3600}), FakeResp(201, {"id": "X-1"})]
        with mock.patch("requests.request", side_effect=responses):
            res, resp = _quiet_client().create_product({"name": "Test"})
        return res.result == "PASSED" and resp.json()["id"] == "X-1", "Simulated create returned id X-1."

    def redaction():
        r = redact({"client_secret": "s", "nested": {"access_token": "t"}, "name": "ok"})
        ok = r["client_secret"] == "***REDACTED***" and r["nested"]["access_token"] == "***REDACTED***"
        return ok, "Secrets are redacted before logging."

    def webhook_sig():
        body = b'{"id":"evt_1"}'
        good = verify_signature("k", body, compute_signature("k", body))
        bad = verify_signature("k", body, "deadbeef")
        return good and not bad, "Valid HMAC accepted, invalid HMAC rejected."

    case("OAuth token parsing", "auth", auth_ok)
    case("OAuth failure handling", "auth", auth_fail)
    case("Product create flow", "products", product_create)
    case("Secret redaction", "auth", redaction)
    case("Webhook signature verification", "webhooks", webhook_sig)
    return results
