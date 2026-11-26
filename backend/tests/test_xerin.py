"""MOCK tests for the Xerin adapter. No request in this file ever reaches Xerin."""
import json
from unittest import mock

import pytest

from apps.integrations.models import ApiTestResult, WebhookEvent
from apps.integrations.sync import push_product
from apps.integrations.webhooks import compute_signature
from apps.integrations.xerin.client import XerinClient
from apps.integrations.xerin.endpoints import match_allowed

pytestmark = pytest.mark.django_db


class R:
    def __init__(self, status, body):
        self.status_code, self._b, self.text, self.headers = status, body, json.dumps(body), {}

    def json(self):
        return self._b


@pytest.fixture
def xerin_cfg(settings):
    settings.XERIN = {**settings.XERIN, "BASE_URL": "https://sandbox.xerin.test", "CLIENT_ID": "cid",
                      "CLIENT_SECRET": "very-secret", "ACCESS_TOKEN": "", "WEBHOOK_SECRET": "whsec",
                      "ENVIRONMENT": "sandbox", "ALLOW_PRODUCTION": False}
    return settings.XERIN


def test_not_configured_is_reported_not_faked(admin_api, settings):
    settings.XERIN = {**settings.XERIN, "BASE_URL": "", "CLIENT_ID": "", "CLIENT_SECRET": "", "ACCESS_TOKEN": ""}
    r = admin_api.post("/api/integration/test-connection/")
    assert r.data["result"] == "NOT CONFIGURED"


def test_production_blocked_without_explicit_flag(xerin_cfg, settings):
    settings.XERIN = {**xerin_cfg, "ENVIRONMENT": "production"}
    assert XerinClient().test_connection().result == "NOT CONFIGURED"


def test_authentication_success_and_secret_redaction(xerin_cfg):
    with mock.patch("requests.request", return_value=R(200, {"access_token": "tok-123", "expires_in": 3600})) as m:
        assert XerinClient().authenticate()["access_token"] == "tok-123"
    assert m.call_args.kwargs["data"]["grant_type"] == "client_credentials"
    log = ApiTestResult.objects.get(category="auth")
    assert log.request_payload["client_secret"] == "***REDACTED***"
    assert "tok-123" not in log.response_body
    assert log.mode == "LIVE_SANDBOX"


def test_authentication_failure(xerin_cfg):
    with mock.patch("requests.request", return_value=R(401, {"error": "invalid_client"})):
        with pytest.raises(RuntimeError):
            XerinClient().authenticate()
    assert ApiTestResult.objects.get().result == "FAILED"


def test_failed_network_request_logged(xerin_cfg):
    import requests
    with mock.patch("requests.request", side_effect=[R(200, {"access_token": "t"}), requests.ConnectionError("down")]):
        result, resp = XerinClient().list_products()
    assert resp is None and result.result == "FAILED" and "ConnectionError" in result.error


def test_product_sync_saves_external_id(xerin_cfg, product):
    with mock.patch("requests.request", side_effect=[R(200, {"access_token": "t"}), R(201, {"id": "xp_9"})]):
        mapping, result = push_product(product)
    assert mapping.status == "synced" and mapping.xerin_id == "xp_9" and mapping.last_operation == "create"
    with mock.patch("requests.request", return_value=R(200, {"id": "xp_9"})) as m:
        mapping, _ = push_product(product)
    assert m.call_args.args[0] == "PUT" and m.call_args.args[1].endswith("/products/xp_9")


def test_product_sync_failure_preserves_local_product(xerin_cfg, product):
    with mock.patch("requests.request", side_effect=[R(200, {"access_token": "t"}), R(500, {"error": "boom"})]):
        mapping, _ = push_product(product)
    product.refresh_from_db()
    assert mapping.status == "failed" and mapping.last_error == "HTTP 500" and product.pk


def test_workspace_rejects_non_allowlisted_paths(admin_api, xerin_cfg):
    r = admin_api.post("/api/integration/request/", {"method": "GET", "path": "https://evil.example.com/x"}, format="json")
    assert r.status_code == 400
    assert admin_api.post("/api/integration/request/", {"method": "GET", "path": "/admin/secrets"},
                          format="json").status_code == 400
    assert match_allowed("GET", "/products/abc")["key"] == "products.detail"


def test_mock_suite_is_labelled_mock(admin_api):
    data = admin_api.post("/api/integration/mock-suite/").data
    assert data and all(r["mode"] == "MOCK" for r in data)
    assert all(r["result"] == "PASSED" for r in data), data
    status = admin_api.get("/api/integration/status/").data
    assert status["stats"]["total"] == 0  # mock tests never count as live Xerin traffic


def test_webhook_signature_and_dedup(api, xerin_cfg):
    body = json.dumps({"id": "evt_1", "type": "order.updated"}).encode()
    sig = compute_signature("whsec", body)
    url = "/api/webhooks/xerin/"
    assert api.post(url, body, content_type="application/json", HTTP_X_XERIN_SIGNATURE="bad").status_code == 401
    assert api.post(url, body, content_type="application/json", HTTP_X_XERIN_SIGNATURE=sig).status_code == 200
    r = api.post(url, body, content_type="application/json", HTTP_X_XERIN_SIGNATURE=f"sha256={sig}")
    assert r.status_code == 200 and "Duplicate" in r.data["detail"]
    assert WebhookEvent.objects.count() == 1
