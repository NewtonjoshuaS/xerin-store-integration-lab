import json

from django.db.models import Avg, Count, Max, Q
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response

from apps.catalog.models import Product

from .mock_suite import run_mock_suite
from .models import ApiTestResult, WebhookEvent, XerinProductMapping
from .sync import check_product_status, push_product
from .xerin.client import PROTECTED_HEADERS, XerinClient
from .xerin.endpoints import allowed_endpoints, match_allowed


class ApiTestResultSerializer(serializers.ModelSerializer):
    class Meta:
        model = ApiTestResult
        fields = "__all__"


def _live_stats():
    live = ApiTestResult.objects.exclude(mode=ApiTestResult.Mode.MOCK)
    agg = live.aggregate(total=Count("id"), passed=Count("id", filter=Q(result="PASSED")),
                         failed=Count("id", filter=Q(result="FAILED")), avg_ms=Avg("duration_ms"))
    last_auth = live.filter(category="auth").exclude(result="NOT CONFIGURED").first()
    return {
        **agg,
        "avg_ms": round(agg["avg_ms"] or 0),
        "last_sync": XerinProductMapping.objects.aggregate(t=Max("last_synced_at"))["t"],
        "last_connection": ApiTestResultSerializer(last_auth).data if last_auth else None,
    }


@api_view(["GET"])
@permission_classes([IsAdminUser])
def status_view(request):
    client = XerinClient()
    return Response({"config": client.config_status(), "stats": _live_stats(),
                     "webhooks_received": WebhookEvent.objects.count()})


@api_view(["POST"])
@permission_classes([IsAdminUser])
def test_connection(request):
    return Response(ApiTestResultSerializer(XerinClient().test_connection()).data)


@api_view(["POST"])
@permission_classes([IsAdminUser])
def fetch_products(request):
    """Xerin has no "list products" endpoint; check GET /products/{external_id} for pushed products."""
    ids = request.data.get("product_ids") if hasattr(request.data, "get") else None
    mappings = XerinProductMapping.objects.exclude(xerin_id="").select_related("product")
    if ids:
        mappings = mappings.filter(product_id__in=[int(i) for i in ids if str(i).isdigit()])
    mappings = list(mappings.order_by("-last_synced_at")[:20])
    if not mappings:
        return Response({"detail": "No products have been pushed to Xerin yet. Push one from Admin > Products "
                                   "(sync icon), then check its status here."}, status=400)
    results = [check_product_status(m.product) for m in mappings]
    return Response(ApiTestResultSerializer(results, many=True).data)


@api_view(["POST"])
@permission_classes([IsAdminUser])
def push_product_view(request, pk):
    product = Product.objects.filter(pk=pk).first()
    if not product:
        return Response({"detail": "Product not found."}, status=404)
    mapping, result = push_product(product)
    return Response({"sync": {"status": mapping.status, "xerin_id": mapping.xerin_id, "last_error": mapping.last_error,
                              "last_synced_at": mapping.last_synced_at},
                     "result": ApiTestResultSerializer(result).data})


@api_view(["GET"])
@permission_classes([IsAdminUser])
def endpoints_view(request):
    return Response(allowed_endpoints())


@api_view(["POST"])
@permission_classes([IsAdminUser])
def workspace_request(request):
    """Send a request to an ALLOWLISTED Xerin path only. Never a free proxy to arbitrary URLs."""
    method = str(request.data.get("method", "GET")).upper()
    path = str(request.data.get("path", ""))
    entry = match_allowed(method, path)
    if not entry:
        return Response({"detail": f"{method} {path} is not in the allowed endpoint list."}, status=400)
    body = request.data.get("body")
    if isinstance(body, str) and body.strip():
        try:
            body = json.loads(body)
        except ValueError:
            return Response({"detail": "Request body must be valid JSON."}, status=400)
    elif not body:
        body = None
    headers = request.data.get("headers") or {}
    if not isinstance(headers, dict):
        return Response({"detail": "Headers must be a JSON object."}, status=400)
    # Callers cannot override auth or host headers.
    headers = {k: str(v) for k, v in headers.items() if k.lower() not in PROTECTED_HEADERS}
    result, _ = XerinClient().raw(method, path, body=body, headers=headers)
    result.name = f"Workspace: {entry['key']}"
    result.category = entry["category"]
    result.save(update_fields=["name", "category"])
    return Response(ApiTestResultSerializer(result).data)


@api_view(["POST"])
@permission_classes([IsAdminUser])
def mock_suite_view(request):
    return Response(ApiTestResultSerializer(run_mock_suite(), many=True).data)


@api_view(["GET"])
@permission_classes([IsAdminUser])
def results_view(request):
    qs = ApiTestResult.objects.all()
    p = request.query_params
    for f in ("result", "mode", "category"):
        if p.get(f):
            qs = qs.filter(**{f: p[f]})
    if p.get("search"):
        qs = qs.filter(Q(name__icontains=p["search"]) | Q(endpoint__icontains=p["search"]) | Q(error__icontains=p["search"]))
    pager = PageNumberPagination()
    pager.page_size = 25
    page = pager.paginate_queryset(qs, request)
    return pager.get_paginated_response(ApiTestResultSerializer(page, many=True).data)


@api_view(["GET"])
@permission_classes([IsAdminUser])
def webhook_events_view(request):
    return Response(list(WebhookEvent.objects.values("id", "event_id", "event_type", "signature_valid",
                                                     "processed", "error", "received_at")[:50]))
