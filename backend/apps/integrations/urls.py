from django.urls import path

from . import views, webhooks

urlpatterns = [
    path("integration/status/", views.status_view),
    path("integration/test-connection/", views.test_connection),
    path("integration/products/status/", views.fetch_products),
    path("integration/products/fetch/", views.fetch_products),  # backwards-compatible alias
    path("integration/products/<int:pk>/push/", views.push_product_view),
    path("integration/endpoints/", views.endpoints_view),
    path("integration/request/", views.workspace_request),
    path("integration/mock-suite/", views.mock_suite_view),
    path("integration/results/", views.results_view),
    path("integration/webhooks/", views.webhook_events_view),
    path("webhooks/xerin/", webhooks.xerin_webhook),
]
