from django.urls import include, path
from rest_framework.routers import DefaultRouter

from apps.accounts import views as auth_views

from . import views

public = DefaultRouter()
public.register("products", views.PublicProductViewSet, basename="product")
admin = DefaultRouter()
admin.register("products", views.AdminProductViewSet, basename="admin-product")
admin.register("categories", views.AdminCategoryViewSet, basename="admin-category")

urlpatterns = [
    path("auth/login/", auth_views.login),
    path("auth/logout/", auth_views.logout),
    path("auth/me/", auth_views.me),
    path("categories/", views.PublicCategoryList.as_view()),
    path("settings/", views.public_settings),
    path("admin/settings/", views.admin_settings),
    path("admin/", include(admin.urls)),
    path("", include(public.urls)),
]
