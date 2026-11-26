from django.conf import settings
from rest_framework import serializers

from .models import Category, Product, ProductImage, StoreSettings

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}


def validate_image_file(f):
    if f.size > settings.MAX_IMAGE_UPLOAD_BYTES:
        raise serializers.ValidationError("Image exceeds 5 MB limit.")
    if (getattr(f, "content_type", "") or "").lower() not in ALLOWED_IMAGE_TYPES:
        raise serializers.ValidationError("Only JPEG, PNG, WEBP or GIF images are allowed.")
    return f


class CategorySerializer(serializers.ModelSerializer):
    product_count = serializers.IntegerField(read_only=True, required=False)

    class Meta:
        model = Category
        fields = ["id", "name", "slug", "description", "product_count"]
        read_only_fields = ["slug"]


class ProductImageSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = ProductImage
        fields = ["id", "url", "alt_text", "position"]

    def get_url(self, obj):
        if obj.image:
            request = self.context.get("request")
            return request.build_absolute_uri(obj.image.url) if request else obj.image.url
        return obj.image_url


class ProductSerializer(serializers.ModelSerializer):
    images = ProductImageSerializer(many=True, read_only=True)
    category = CategorySerializer(read_only=True)
    category_id = serializers.PrimaryKeyRelatedField(
        queryset=Category.objects.all(), source="category", write_only=True, allow_null=True, required=False
    )
    in_stock = serializers.BooleanField(read_only=True)
    sync = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            "id", "sku", "name", "slug", "description", "specifications", "price", "compare_at_price",
            "quantity", "in_stock", "category", "category_id", "status", "is_featured", "is_bestseller",
            "images", "created_at", "updated_at", "sync",
        ]
        read_only_fields = ["slug", "created_at", "updated_at"]

    def get_sync(self, obj):
        if not self.context.get("admin"):
            return None
        m = getattr(obj, "xerin_mapping", None)
        if not m:
            return {"status": "not_synced"}
        return {"status": m.status, "xerin_id": m.xerin_id, "last_synced_at": m.last_synced_at,
                "last_error": m.last_error}

    def validate(self, attrs):
        price = attrs.get("price", getattr(self.instance, "price", None))
        cap = attrs.get("compare_at_price", getattr(self.instance, "compare_at_price", None))
        if cap is not None and price is not None and cap <= price:
            raise serializers.ValidationError(
                {"compare_at_price": "Previous price must be higher than the current price."}
            )
        return attrs


class ImageUploadSerializer(serializers.Serializer):
    # ImageField also runs Pillow verification, rejecting non-image payloads.
    image = serializers.ImageField(validators=[validate_image_file])
    alt_text = serializers.CharField(required=False, allow_blank=True, max_length=200)


class StoreSettingsSerializer(serializers.ModelSerializer):
    logo_url = serializers.SerializerMethodField()
    logo = serializers.ImageField(write_only=True, required=False, validators=[validate_image_file])

    class Meta:
        model = StoreSettings
        fields = ["store_name", "logo", "logo_url", "description", "currency", "contact_email",
                  "contact_phone", "address", "delivery_info"]

    def get_logo_url(self, obj):
        if obj.logo:
            r = self.context.get("request")
            return r.build_absolute_uri(obj.logo.url) if r else obj.logo.url
        return None
