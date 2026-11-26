import io

import pytest
from django.contrib.auth import get_user_model
from PIL import Image

from apps.catalog.models import Product
from apps.orders.models import Order

pytestmark = pytest.mark.django_db


def checkout_payload(product_id, qty=1, **extra):
    return {"full_name": "Asha Juma", "email": "Asha@Example.com", "phone": "+255 712 345 678",
            "address": "Plot 12, Msasani", "region": "Dar es Salaam", "district": "Kinondoni",
            "payment_method": "cod", "items": [{"product_id": product_id, "quantity": qty}], **extra}


# ---- authentication -------------------------------------------------------
def test_login_returns_token(api):
    get_user_model().objects.create_superuser("adm", "a@example.com", "Sup3r-secret-pw")
    r = api.post("/api/auth/login/", {"username": "adm", "password": "Sup3r-secret-pw"}, format="json")
    assert r.status_code == 200 and r.data["token"] and r.data["user"]["is_staff"]


def test_login_rejects_bad_password(api):
    get_user_model().objects.create_user("u", "u@example.com", "Right-pass-123")
    assert api.post("/api/auth/login/", {"username": "u", "password": "wrong"}, format="json").status_code == 400


def test_admin_routes_require_staff(api, product):
    assert api.get("/api/admin/products/").status_code == 401
    get_user_model().objects.create_user("cust", "c@example.com", "Cust-pass-1234")
    token = api.post("/api/auth/login/", {"username": "cust", "password": "Cust-pass-1234"}, format="json").data["token"]
    api.credentials(HTTP_AUTHORIZATION=f"Token {token}")
    assert api.get("/api/admin/products/").status_code == 403
    assert api.get("/api/integration/status/").status_code == 403


# ---- products -------------------------------------------------------------
def test_public_listing_only_shows_published(api, product):
    Product.objects.create(sku="D-1", name="Hidden Draft", price=1, quantity=1)
    names = [p["name"] for p in api.get("/api/products/").data["results"]]
    assert names == ["Test Gadget"]


def test_search_and_price_filter(api, product):
    assert api.get("/api/products/?search=gadget").data["count"] == 1
    assert api.get("/api/products/?max_price=500").data["count"] == 0
    assert api.get("/api/products/?category=gadgets").data["count"] == 1


def test_admin_create_edit_delete_product(admin_api):
    r = admin_api.post("/api/admin/products/", {"sku": "N-1", "name": "New Thing", "price": "5000.00",
                                                "quantity": 3, "status": "published"}, format="json")
    assert r.status_code == 201, r.data
    pid = r.data["id"]
    assert r.data["sync"]["status"] == "pending"
    r = admin_api.patch(f"/api/admin/products/{pid}/", {"price": "4500.00"}, format="json")
    assert r.status_code == 200 and r.data["price"] == "4500.00"
    assert admin_api.delete(f"/api/admin/products/{pid}/").status_code == 204
    assert not Product.objects.filter(pk=pid).exists()


def test_compare_price_must_exceed_price(admin_api):
    r = admin_api.post("/api/admin/products/", {"sku": "N-2", "name": "X", "price": "100", "compare_at_price": "50",
                                                "quantity": 1}, format="json")
    assert r.status_code == 400 and "compare_at_price" in r.data


def test_image_upload_validates_files(admin_api, product, tmp_path, settings):
    settings.MEDIA_ROOT = tmp_path
    buf = io.BytesIO()
    Image.new("RGB", (10, 10), "red").save(buf, "PNG")
    buf.name = "red.png"
    buf.seek(0)
    r = admin_api.post(f"/api/admin/products/{product.id}/images/", {"image": buf}, format="multipart")
    assert r.status_code == 201, r.data
    fake = io.BytesIO(b"not an image")
    fake.name = "evil.png"
    assert admin_api.post(f"/api/admin/products/{product.id}/images/", {"image": fake},
                          format="multipart").status_code == 400


# ---- checkout / orders / inventory ---------------------------------------
def test_checkout_creates_order_and_decrements_stock(api, product):
    r = api.post("/api/checkout/", checkout_payload(product.id, 2), format="json")
    assert r.status_code == 201, r.data
    assert r.data["number"].startswith("XL-") and r.data["total"] == "20000.00"
    assert r.data["payment_status"] == "unpaid"
    product.refresh_from_db()
    assert product.quantity == 3
    lookup = api.get(f"/api/orders/{r.data['number']}/?email=asha@example.com")
    assert lookup.status_code == 200
    assert api.get(f"/api/orders/{r.data['number']}/?email=other@example.com").status_code == 404


def test_checkout_rejects_overselling(api, product):
    r = api.post("/api/checkout/", checkout_payload(product.id, 6), format="json")
    assert r.status_code == 400
    product.refresh_from_db()
    assert product.quantity == 5 and Order.objects.count() == 0


def test_online_payment_is_never_marked_paid(api, product):
    r = api.post("/api/checkout/", checkout_payload(product.id, payment_method="online_placeholder"), format="json")
    assert r.status_code == 201 and r.data["payment_status"] == "awaiting_provider"


def test_checkout_rejects_empty_cart(api):
    p = checkout_payload(1)
    p["items"] = []
    assert api.post("/api/checkout/", p, format="json").status_code == 400


def test_admin_order_status_update_and_stats(api, admin_api, product):
    number = api.post("/api/checkout/", checkout_payload(product.id), format="json").data["number"]
    oid = Order.objects.get(number=number).id
    assert admin_api.patch(f"/api/admin/orders/{oid}/", {"status": "completed"}, format="json").data["status"] == "completed"
    stats = admin_api.get("/api/admin/stats/").data
    assert stats["orders"]["completed"] == 1 and stats["customers"] == 1
    assert admin_api.get("/api/admin/customers/").data["count"] == 1
