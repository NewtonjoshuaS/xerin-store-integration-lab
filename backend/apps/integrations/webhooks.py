"""Xerin webhook receiver.

Per the official docs: every delivery is signed with a hex HMAC-SHA256 of the raw request body
using your webhook secret, sent in the X-Xerin-Signature header. Payload: {"type": "order.created",
"data": {...}}. A "sha256=" prefix is also tolerated. Requests are rejected when no secret is set.

The docs do not name an event id field, so de-duplication uses `id`/`event_id` when present and
otherwise a SHA-256 of the raw body (an identical redelivery is ignored).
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
        if not isinstance(payload, dict):
            raise ValueError
    except ValueError:
        return Response({"detail": "Invalid JSON payload."}, status=400)
    event_id = str(payload.get("id") or payload.get("event_id") or "")[:120]
    if not event_id:
        event_id = "body-" + hashlib.sha256(body).hexdigest()[:40]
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
