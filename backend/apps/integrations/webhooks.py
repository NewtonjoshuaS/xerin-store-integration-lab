"""Xerin webhook receiver.

UNVERIFIED SCHEME: Xerin's signing method is not documented in material we could access.
We implement the most common pattern - hex HMAC-SHA256 of the raw body using
XERIN_WEBHOOK_SECRET, sent in the header named by XERIN_WEBHOOK_SIGNATURE_HEADER
(optionally prefixed "sha256="). Adjust once the official spec is confirmed.
Requests are rejected when no secret is configured.
"""
import hashlib
import hmac
import json

from django.conf import settings
from django.db import IntegrityError, transaction
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .models import WebhookEvent


def compute_signature(secret, body: bytes):
    return hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()


def verify_signature(secret, body: bytes, header_value: str):
    if not secret or not header_value:
        return False
    sig = header_value.split("=", 1)[1] if header_value.startswith("sha256=") else header_value
    return hmac.compare_digest(compute_signature(secret, body), sig.strip())


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
def xerin_webhook(request):
    cfg = settings.XERIN
    if not cfg["WEBHOOK_SECRET"]:
        return Response({"detail": "Webhooks not configured."}, status=503)
    body = request.body
    header = request.headers.get(cfg["WEBHOOK_SIGNATURE_HEADER"], "")
    if not verify_signature(cfg["WEBHOOK_SECRET"], body, header):
        return Response({"detail": "Invalid signature."}, status=401)
    try:
        payload = json.loads(body)
        event_id = str(payload.get("id") or payload.get("event_id") or "")
    except (ValueError, AttributeError):
        return Response({"detail": "Invalid JSON payload."}, status=400)
    if not event_id:
        return Response({"detail": "Missing event id."}, status=400)
    try:
        with transaction.atomic():
            event = WebhookEvent.objects.create(event_id=event_id, event_type=str(payload.get("type", ""))[:80],
                                                payload=payload, signature_valid=True)
    except IntegrityError:
        return Response({"detail": "Duplicate event ignored.", "event_id": event_id}, status=200)
    # Event-specific handling is intentionally minimal until event types are documented.
    event.processed = True
    event.save(update_fields=["processed"])
    return Response({"received": True, "event_id": event_id})
