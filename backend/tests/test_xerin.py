"""MOCK tests for the Xerin adapter. No request in this file ever reaches Xerin."""
import json
from decimal import Decimal
from unittest import mock

import pytest

from apps.catalog.models import ProductImage
from apps.integrations.models import ApiTestResult, WebhookEvent, XerinProductMapping
from apps.integrations.sync import idempotency_key, product_payload, push_product
from apps.integrations.webhooks import compute_signature
from apps.integrations.xerin.client import XerinClient
from apps.integrations.xerin.endpoints import match_allowed

pytestmark = pytest.mark.django_db
BASE = "https://api.xerinmarketplace.com/api-hub/v1/integrations"


class R:
    def __init__(self, status, body):
        self.status_code, self._b, self.text, self.headers = status, body, json.dumps(body), {}

    def json(self):
        return self._b


@pytest.fixture
def xerin_cfg(settings):
    settings.XERIN = {**settings.XERIN, "BASE_URL": BASE, "API_KEY": "pk_test", "API_SECRET": "very-secret",
                      "CLIENT_ID": "", "CLIENT_SECRET": "", "WEBHOOK_SECRET": "whsec",
                      "ENVIRONMENT": "sandbox", "ALLOW_PRODUCTION": False, "PUBLIC_MEDIA_BASE_URL": ""}
    return settings.XERIN


def test_not_configured_is_reported_not_faked(admin_api, settings):
    settings.XERIN = {**settings.XERIN, "BASE_URL": BASE, "API_KEY": "", "API_SECRET": "", "CLIENT_ID": "",
                      "CLIENT_SECRET": ""}
    with mock.patch("requests.request") as m:
        r = admin_api.post("/api/integration/test-connection/")
    assert r.data["result"] == "NOT CONFIGURED" and not m.called


def test_production_blocked_without_explicit_flag(xerin_cfg, settings):
    settings.XERIN = {**xerin_cfg, "ENVIRONMENT": "production"}
    with mock.patch("requests.request") as m:
        assert XerinClient().ping().result == "NOT CONFIGURED"
    assert not m.called


def test_ping_sends_api_key_headers_and_redacts_them(xerin_cfg):
    with mock.patch("requests.request", return_value=R(200, {"ok": True})) as m:
        result = XerinClient().ping()
    assert m.call_args.args == ("GET", f"{BASE}/ping")
    assert m.call_args.kwargs["headers"]["X-API-Key"] == "pk_test"
    assert m.call_args.kwargs["headers"]["X-API-Secret"] == "very-secret"
    assert result.result == "PASSED" and result.mode == "LIVE_SANDBOX"
    assert result.request_headers["X-API-Secret"] == "***REDACTED***"
    assert result.request_headers["X-API-Key"] == "***REDACTED***"


def test_invalid_credentials_use_documented_error_meaning(xerin_cfg):
    with mock.patch("requests.request", return_value=R(401, {"detail": "invalid"})):
        result = XerinClient().ping()
    assert result.result == "FAILED" and "invalid API key" in result.error


def test_failed_network_request_logged(xerin_cfg):
    import requests
    with mock.patch("requests.request", side_effect=requests.ConnectionError("down")):
        result = XerinClient().ping()
    assert result.result == "FAILED" and "ConnectionError" in result.error


def test_product_payload_matches_documented_schema(xerin_cfg, product, settings):
    product.compare_at_price, product.price = Decimal("12000"), Decimal("10000")
    ProductImage.objects.create(product=product, image_url="https://cdn.example.com/a.jpg")
    p = product_payload(product)
    assert p["external_id"] == str(product.pk) and p["name"] == "Test Gadget" and p["sku"] == "SKU-1"
    assert p["price"] == 12000 and p["sale_price"] == 10000 and p["currency"] == "TZS"
    assert p["stock"] == 5 and p["category"] == "Gadgets" and p["images"] == ["https://cdn.example.com/a.jpg"]


def test_product_sync_upserts_with_idempotency_key(xerin_cfg, product):
    with mock.patch("requests.request", return_value=R(200, {"status": "synced"})) as m:
        mapping, result = push_product(product)
    assert m.call_args.args == ("POST", f"{BASE}/products")
    key = m.call_args.kwargs["headers"]["Idempotency-Key"]
    assert key == idempotency_key(m.call_args.kwargs["json"])
    assert mapping.status == "synced" and mapping.xerin_id == str(product.pk) and mapping.last_operation == "create"
    with mock.patch("requests.request", return_value=R(200, {})) as m:
        mapping, _ = push_product(product)
    assert m.call_args.kwargs["headers"]["Idempotency-Key"] == key  # unchanged product, same key
    assert mapping.last_operation == "update"
    product.price = 9000
    product.save()
    with mock.patch("requests.request", return_value=R(200, {})) as m:
        push_product(product)
    assert m.call_args.kwargs["headers"]["Idempotency-Key"] != key  # changed product, new key


def test_product_sync_failure_preserves_local_product(xerin_cfg, product):
    with mock.patch("requests.request", return_value=R(422, {"detail": "product_rejected"})):
        mapping, _ = push_product(product)
    product.refresh_from_db()
    assert mapping.status == "failed" and "422" in mapping.last_error and product.pk


def test_status_check_uses_external_id(admin_api, xerin_cfg, product):
    assert admin_api.post("/api/integration/products/status/").status_code == 400  # nothing pushed yet
    XerinProductMapping.objects.create(product=product, xerin_id=str(product.pk), status="synced")
    with mock.patch("requests.request", return_value=R(200, {"status": "synced"})) as m:
        r = admin_api.post("/api/integration/products/status/")
    assert m.call_args.args == ("GET", f"{BASE}/products/{product.pk}") and r.data[0]["result"] == "PASSED"


def test_workspace_rejects_non_allowlisted_paths_and_auth_overrides(admin_api, xerin_cfg):
    r = admin_api.post("/api/integration/request/", {"method": "GET", "path": "https://evil.example.com/x"}, format="json")
    assert r.status_code == 400
    assert admin_api.post("/api/integration/request/", {"method": "GET", "path": "/admin/secrets"},
                          format="json").status_code == 400
    assert match_allowed("GET", "/products/abc")["key"] == "products.detail"
    assert match_allowed("GET", "/webhooks/7/deliveries")["key"] == "webhooks.deliveries"
    with mock.patch("requests.request", return_value=R(200, {})) as m:
        admin_api.post("/api/integration/request/", {"method": "GET", "path": "/ping",
                                                     "headers": {"X-API-Key": "attacker"}}, format="json")
    assert m.call_args.kwargs["headers"]["X-API-Key"] == "pk_test"


def test_mock_suite_is_labelled_mock(admin_api):
    data = admin_api.post("/api/integration/mock-suite/").data
    assert data and all(r["mode"] == "MOCK" for r in data)
    assert all(r["result"] == "PASSED" for r in data), data
    status = admin_api.get("/api/integration/status/").data
    assert status["stats"]["total"] == 0  # mock tests never count as live Xerin traffic


def test_webhook_signature_and_dedup(api, xerin_cfg):
    body = json.dumps({"type": "order.created", "data": {"order_id": "o1"}}).encode()
    sig = compute_signature("whsec", body)
    url = "/api/webhooks/xerin/"
    assert api.post(url, body, content_type="application/json", HTTP_X_XERIN_SIGNATURE="bad").status_code == 401
    r = api.post(url, body, content_type="application/json", HTTP_X_XERIN_SIGNATURE=sig)
    assert r.status_code == 200 and r.data["received"]
    r = api.post(url, body, content_type="application/json", HTTP_X_XERIN_SIGNATURE=sig)
    assert r.status_code == 200 and "Duplicate" in r.data["detail"]
    assert WebhookEvent.objects.get().event_type == "order.created"
