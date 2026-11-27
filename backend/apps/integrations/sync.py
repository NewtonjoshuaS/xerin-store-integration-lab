"""Product synchronisation strategy (local first, Xerin second).

1. Product is saved locally (caller).  2. Mapping marked PENDING.
3. When an admin pushes, the integration config is checked.
4. Product is sent with POST /products, which upserts by `external_id` (our local product id),
   with an Idempotency-Key derived from the payload so retries never create duplicates.
5. external_id is stored in the mapping.  6. Status updated.  7. Request logged (ApiTestResult).
A failed sync never deletes or modifies the local product; it can be retried.
"""
import hashlib
import json
from decimal import Decimal

from django.conf import settings
from django.utils import timezone

from .models import ApiTestResult, SyncStatus, XerinProductMapping
from .xerin.client import XerinClient


def mark_pending(product):
    m, _ = XerinProductMapping.objects.get_or_create(product=product)
    if m.status != SyncStatus.PENDING:
        m.status = SyncStatus.PENDING
        m.save(update_fields=["status", "updated_at"])
    return m


def external_id(product):
    return str(product.pk)


def _number(value):
    """Docs type price as number; send integers when there are no cents (TZS)."""
    value = Decimal(str(value))
    return int(value) if value == value.to_integral_value() else float(value)


def image_urls(product):
    """Up to 20 publicly reachable image URLs. Uploaded files need PUBLIC_MEDIA_BASE_URL."""
    base = settings.XERIN.get("PUBLIC_MEDIA_BASE_URL", "")
    urls = []
    for img in product.images.all():
        if img.image_url:
            urls.append(img.image_url)
        elif img.image:
            url = img.image.url
            if url.startswith("http"):  # object storage (e.g. Supabase Storage) already gives a public URL
                urls.append(url)
            elif base:
                urls.append(base + url)
    return urls[:20]


def product_payload(product):
    """Fields from the documented Product schema for POST /products."""
    payload = {
        "external_id": external_id(product),
        "name": product.name[:255],
        "sku": product.sku[:100],
        "description": product.description,
        "currency": settings.XERIN.get("CURRENCY", "TZS"),
        "stock": product.quantity,
        "images": image_urls(product),
    }
    # Local model: price = selling price, compare_at_price = original price shown struck through.
    # Xerin: price = base price, sale_price = discounted price.
    if product.compare_at_price and product.compare_at_price > product.price:
        payload["price"] = _number(product.compare_at_price)
        payload["sale_price"] = _number(product.price)
    else:
        payload["price"] = _number(product.price)
    if product.category:
        payload["category"] = product.category.name[:160]
    return payload


def idempotency_key(payload):
    digest = hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()[:24]
    return f"product-{payload['external_id']}-{digest}"


def push_product(product, client=None):
    client = client or XerinClient()
    m = mark_pending(product)
    payload = product_payload(product)
    result, resp = client.upsert_product(payload, idempotency_key=idempotency_key(payload))
    m.last_operation = "update" if m.xerin_id else "create"
    if result.result == ApiTestResult.Result.PASSED:
        m.xerin_id = payload["external_id"]
        m.status, m.last_error, m.last_synced_at = SyncStatus.SYNCED, "", timezone.now()
    elif result.result == ApiTestResult.Result.NOT_CONFIGURED:
        m.status, m.last_error = SyncStatus.NOT_CONFIGURED, result.error
    else:
        m.status, m.last_error = SyncStatus.FAILED, result.error or "Unknown error"
    m.save()
    return m, result


def check_product_status(product, client=None):
    """GET /products/{external_id}. Returns the logged ApiTestResult."""
    client = client or XerinClient()
    result, _ = client.get_product(external_id(product))
    return result
