from django.db.models import Count, Q
from rest_framework import generics, status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAdminUser
from rest_framework.response import Response

from .models import Category, Product, ProductImage, StoreSettings
from .serializers import (CategorySerializer, ImageUploadSerializer, ProductImageSerializer, ProductSerializer,
                          StoreSettingsSerializer)

ORDERINGS = {"price": "price", "-price": "-price", "newest": "-created_at", "name": "name"}


def apply_product_filters(qs, params):
    q = params.get("search", "").strip()
    if q:
        qs = qs.filter(Q(name__icontains=q) | Q(description__icontains=q) | Q(sku__icontains=q))
    if params.get("category"):
        qs = qs.filter(category__slug=params["category"])
    for key, lookup in (("min_price", "price__gte"), ("max_price", "price__lte")):
        try:
            if params.get(key):
                qs = qs.filter(**{lookup: float(params[key])})
        except ValueError:
            pass
    if params.get("featured") == "true":
        qs = qs.filter(is_featured=True)
    if params.get("bestseller") == "true":
        qs = qs.filter(is_bestseller=True)
    ordering = ORDERINGS.get(params.get("ordering", ""))
    return qs.order_by(ordering) if ordering else qs


class PublicProductViewSet(viewsets.ReadOnlyModelViewSet):
    """Storefront catalogue: only published products are visible."""

    serializer_class = ProductSerializer
    permission_classes = [AllowAny]
    lookup_field = "slug"

    def get_queryset(self):
        qs = (Product.objects.filter(status=Product.Status.PUBLISHED)
              .select_related("category").prefetch_related("images"))
        if self.action == "list":
            qs = apply_product_filters(qs, self.request.query_params)
            limit = self.request.query_params.get("limit", "")
            if limit.isdigit():
                qs = qs[: int(limit)]
        return qs

    @action(detail=True)
    def related(self, request, slug=None):
        p = self.get_object()
        qs = (Product.objects.filter(status=Product.Status.PUBLISHED, category=p.category)
              .exclude(pk=p.pk).prefetch_related("images")[:4])
        return Response(ProductSerializer(qs, many=True, context={"request": request}).data)


class PublicCategoryList(generics.ListAPIView):
    serializer_class = CategorySerializer
    permission_classes = [AllowAny]
    pagination_class = None

    def get_queryset(self):
        return Category.objects.annotate(product_count=Count("products", filter=Q(products__status="published")))


@api_view(["GET"])
@permission_classes([AllowAny])
def public_settings(request):
    return Response(StoreSettingsSerializer(StoreSettings.load(), context={"request": request}).data)


class AdminProductViewSet(viewsets.ModelViewSet):
    serializer_class = ProductSerializer
    permission_classes = [IsAdminUser]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get_queryset(self):
        qs = Product.objects.select_related("category", "xerin_mapping").prefetch_related("images")
        if self.request.query_params.get("status"):
            qs = qs.filter(status=self.request.query_params["status"])
        return apply_product_filters(qs, self.request.query_params)

    def get_serializer_context(self):
        return {**super().get_serializer_context(), "admin": True}

    def perform_create(self, serializer):
        self._after_save(serializer.save())

    def perform_update(self, serializer):
        self._after_save(serializer.save())

    def _after_save(self, product):
        files = self.request.FILES.getlist("images")
        start = product.images.count()
        for i, f in enumerate(files):
            s = ImageUploadSerializer(data={"image": f})
            s.is_valid(raise_exception=True)
            ProductImage.objects.create(product=product, image=s.validated_data["image"], position=start + i)
        from apps.integrations.sync import mark_pending
        mark_pending(product)

    @action(detail=True, methods=["post"], url_path="images")
    def upload_image(self, request, pk=None):
        product = self.get_object()
        s = ImageUploadSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        img = ProductImage.objects.create(
            product=product, image=s.validated_data["image"],
            alt_text=s.validated_data.get("alt_text", ""), position=product.images.count(),
        )
        return Response(ProductImageSerializer(img, context={"request": request}).data,
                        status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["delete"], url_path=r"images/(?P<image_id>\d+)")
    def delete_image(self, request, pk=None, image_id=None):
        deleted, _ = self.get_object().images.filter(pk=image_id).delete()
        return Response(status=status.HTTP_204_NO_CONTENT if deleted else status.HTTP_404_NOT_FOUND)


class AdminCategoryViewSet(viewsets.ModelViewSet):
    serializer_class = CategorySerializer
    permission_classes = [IsAdminUser]
    pagination_class = None

    def get_queryset(self):
        return Category.objects.annotate(product_count=Count("products"))


@api_view(["GET", "PUT", "PATCH"])
@permission_classes([IsAdminUser])
def admin_settings(request):
    obj = StoreSettings.load()
    if request.method == "GET":
        return Response(StoreSettingsSerializer(obj, context={"request": request}).data)
    s = StoreSettingsSerializer(obj, data=request.data, partial=True, context={"request": request})
    s.is_valid(raise_exception=True)
    s.save()
    return Response(s.data)
