from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("orders", views.AdminOrderViewSet, basename="admin-order")
router.register("customers", views.AdminCustomerViewSet, basename="admin-customer")

urlpatterns = [
    path("checkout/", views.checkout),
    path("orders/<str:number>/", views.order_lookup),
    path("admin/stats/", views.dashboard_stats),
    path("admin/", include(router.urls)),
]
