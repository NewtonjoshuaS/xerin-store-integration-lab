import pytest
from django.contrib.auth import get_user_model
from django.core.cache import cache
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from apps.catalog.models import Category, Product


@pytest.fixture(autouse=True)
def _clear_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def api():
    return APIClient()


@pytest.fixture
def admin_api(db):
    user = get_user_model().objects.create_superuser("boss", "boss@example.com", "Sup3r-secret-pw")
    c = APIClient()
    c.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.create(user=user).key}")
    return c


@pytest.fixture
def product(db):
    cat = Category.objects.create(name="Gadgets")
    return Product.objects.create(sku="SKU-1", name="Test Gadget", price=10000, quantity=5, category=cat,
                                  status=Product.Status.PUBLISHED)
