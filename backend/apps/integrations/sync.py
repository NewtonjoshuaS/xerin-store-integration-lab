"""Product synchronisation strategy (local first, Xerin second).

1. Product is saved locally (caller).  2. Mapping marked PENDING.
3. When an admin pushes, the integration config is checked.  4. Product is sent to Xerin.
5. Returned external id is stored.  6. Status updated.  7. Request logged (ApiTestResult).
A failed sync never deletes or modifies the local product; it can be retried.
"""
from django.utils import timezone

from .models import ApiTestResult, SyncStatus, XerinProductMapping
from .xerin.client import XerinClient


def mark_pending(product):
    m, _ = XerinProductMapping.objects.get_or_create(product=product)
    if m.status != SyncStatus.PENDING:
        m.status = SyncStatus.PENDING
        m.save(update_fields=["status", "updated_at"])
    return m


def product_payload(product):
    """UNVERIFIED field names: map to Xerin's real schema once documentation is available."""
    first = product.images.first()
    return {
        "sku": product.sku,
        "name": product.name,
        "description": product.description,
        "price": str(product.price),
        "compare_at_price": str(product.compare_at_price) if product.compare_at_price else None,
        "currency": "TZS",
        "quantity": product.quantity,
        "category": product.category.name if product.category else None,
        "status": product.status,
        "images": [first.image_url] if first and first.image_url else [],
        "external_reference": f"local-product-{product.pk}",
    }


def extract_id(data):
    if not isinstance(data, dict):
        return ""
    for key in ("id", "product_id", "uuid"):
        if data.get(key):
            return str(data[key])
    inner = data.get("data")
    return extract_id(inner) if isinstance(inner, dict) else ""


def push_product(product, client=None):
    client = client or XerinClient()
    m = mark_pending(product)
    payload = product_payload(product)
    if m.xerin_id:
        result, resp = client.update_product(m.xerin_id, payload)
        m.last_operation = "update"
    else:
        result, resp = client.create_product(payload)
        m.last_operation = "create"
    if result.result == ApiTestResult.Result.PASSED:
        try:
            new_id = extract_id(resp.json())
        except ValueError:
            new_id = ""
        m.xerin_id = m.xerin_id or new_id
        m.status, m.last_error, m.last_synced_at = SyncStatus.SYNCED, "", timezone.now()
        if not m.xerin_id:
            m.last_error = "Request succeeded but no product id found in response (schema unverified)."
    elif result.result == ApiTestResult.Result.NOT_CONFIGURED:
        m.status, m.last_error = SyncStatus.NOT_CONFIGURED, result.error
    else:
        m.status, m.last_error = SyncStatus.FAILED, result.error or "Unknown error"
    m.save()
    return m, result
