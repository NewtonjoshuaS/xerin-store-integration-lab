"""Persistence for the Xerin integration layer.

Local identifiers are always kept separate from Xerin's external identifiers.
"""
from django.db import models


class SyncStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    SYNCED = "synced", "Synced"
    FAILED = "failed", "Failed"
    NOT_CONFIGURED = "not_configured", "Not configured"


class XerinProductMapping(models.Model):
    product = models.OneToOneField("catalog.Product", on_delete=models.CASCADE, related_name="xerin_mapping")
    xerin_id = models.CharField(max_length=128, blank=True, db_index=True)
    status = models.CharField(max_length=16, choices=SyncStatus.choices, default=SyncStatus.PENDING)
    last_synced_at = models.DateTimeField(null=True, blank=True)
    last_error = models.TextField(blank=True)
    last_operation = models.CharField(max_length=32, blank=True)
    updated_at = models.DateTimeField(auto_now=True)


class XerinOrderMapping(models.Model):
    order = models.OneToOneField("orders.Order", on_delete=models.CASCADE, related_name="xerin_mapping")
    xerin_id = models.CharField(max_length=128, blank=True, db_index=True)
    # Idempotency key sent with submissions so retries cannot create duplicates remotely.
    idempotency_key = models.CharField(max_length=64, unique=True)
    status = models.CharField(max_length=16, choices=SyncStatus.choices, default=SyncStatus.PENDING)
    last_synced_at = models.DateTimeField(null=True, blank=True)
    last_error = models.TextField(blank=True)


class XerinCustomerMapping(models.Model):
    customer = models.OneToOneField("orders.Customer", on_delete=models.CASCADE, related_name="xerin_mapping")
    xerin_id = models.CharField(max_length=128, blank=True, db_index=True)
    status = models.CharField(max_length=16, choices=SyncStatus.choices, default=SyncStatus.PENDING)
    last_synced_at = models.DateTimeField(null=True, blank=True)


class ApiTestResult(models.Model):
    """Every outbound Xerin call (and every mock test) is recorded here, secrets redacted."""

    class Result(models.TextChoices):
        PASSED = "PASSED"
        FAILED = "FAILED"
        PENDING = "PENDING"
        NOT_CONFIGURED = "NOT CONFIGURED"
        UNSUPPORTED = "UNSUPPORTED"

    class Mode(models.TextChoices):
        MOCK = "MOCK", "Mock test (no Xerin contact)"
        SANDBOX = "LIVE_SANDBOX", "Live sandbox"
        PRODUCTION = "LIVE_PRODUCTION", "Live production"

    name = models.CharField(max_length=120)
    category = models.CharField(max_length=24, db_index=True)  # auth/products/customers/orders/inventory/webhooks/workspace
    mode = models.CharField(max_length=16, choices=Mode.choices, db_index=True)
    method = models.CharField(max_length=8)
    endpoint = models.CharField(max_length=500)
    request_payload = models.JSONField(null=True, blank=True)
    request_headers = models.JSONField(null=True, blank=True)
    http_status = models.IntegerField(null=True, blank=True)
    response_headers = models.JSONField(null=True, blank=True)
    response_body = models.TextField(blank=True)
    duration_ms = models.IntegerField(null=True, blank=True)
    result = models.CharField(max_length=16, choices=Result.choices, db_index=True)
    error = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]


class WebhookEvent(models.Model):
    event_id = models.CharField(max_length=128, unique=True)  # unique => duplicate deliveries are ignored
    event_type = models.CharField(max_length=80, blank=True)
    payload = models.JSONField()
    signature_valid = models.BooleanField(default=False)
    processed = models.BooleanField(default=False)
    error = models.TextField(blank=True)
    received_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-received_at"]
