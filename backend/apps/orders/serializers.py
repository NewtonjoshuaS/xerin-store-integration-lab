from decimal import Decimal

from django.db import transaction
from rest_framework import serializers

from apps.catalog.models import Product

from .models import Customer, Order, OrderItem


class OrderItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderItem
        fields = ["id", "product", "product_name", "sku", "unit_price", "quantity", "line_total", "image_url"]


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)

    class Meta:
        model = Order
        fields = ["id", "number", "full_name", "email", "phone", "address", "region", "district", "instructions",
                  "payment_method", "payment_status", "status", "subtotal", "shipping", "total", "items",
                  "created_at", "updated_at"]
        read_only_fields = [f for f in fields if f != "status"]


class CheckoutLineSerializer(serializers.Serializer):
    product_id = serializers.IntegerField()
    quantity = serializers.IntegerField(min_value=1, max_value=100)


class CheckoutSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=160)
    email = serializers.EmailField()
    phone = serializers.RegexField(r"^\+?[0-9 ()-]{7,20}$", error_messages={"invalid": "Enter a valid phone number."})
    address = serializers.CharField(max_length=255)
    region = serializers.CharField(max_length=80)
    district = serializers.CharField(max_length=80)
    instructions = serializers.CharField(required=False, allow_blank=True, max_length=1000)
    payment_method = serializers.ChoiceField(choices=Order.PaymentMethod.choices)
    items = CheckoutLineSerializer(many=True)

    def validate_items(self, items):
        if not items:
            raise serializers.ValidationError("Your cart is empty.")
        ids = [i["product_id"] for i in items]
        if len(ids) != len(set(ids)):
            raise serializers.ValidationError("Duplicate products in cart.")
        return items

    @transaction.atomic
    def create(self, data):
        lines = data.pop("items")
        # Lock product rows so concurrent checkouts cannot oversell.
        products = {p.id: p for p in Product.objects.select_for_update().filter(
            id__in=[l["product_id"] for l in lines], status=Product.Status.PUBLISHED)}
        errors, subtotal = [], Decimal("0")
        for line in lines:
            p = products.get(line["product_id"])
            if not p:
                errors.append(f"Product {line['product_id']} is no longer available.")
            elif p.quantity < line["quantity"]:
                errors.append(f"Only {p.quantity} of '{p.name}' left in stock.")
            else:
                subtotal += p.price * line["quantity"]
        if errors:
            raise serializers.ValidationError({"items": errors})

        customer, _ = Customer.objects.update_or_create(
            email=data["email"].lower(), defaults={"full_name": data["full_name"], "phone": data["phone"]}
        )
        payment_status = (Order.PaymentStatus.AWAITING_PROVIDER
                          if data["payment_method"] == Order.PaymentMethod.ONLINE else Order.PaymentStatus.UNPAID)
        order = Order.objects.create(customer=customer, subtotal=subtotal, shipping=Decimal("0"), total=subtotal,
                                     payment_status=payment_status, **{**data, "email": data["email"].lower()})
        for line in lines:
            p = products[line["product_id"]]
            first = p.images.first()
            img = (first.image.url if first and first.image else (first.image_url if first else ""))
            OrderItem.objects.create(order=order, product=p, product_name=p.name, sku=p.sku, unit_price=p.price,
                                     quantity=line["quantity"], line_total=p.price * line["quantity"],
                                     image_url=img if img.startswith("http") else "")
            p.quantity -= line["quantity"]
            p.save(update_fields=["quantity", "updated_at"])
        return order


class CustomerSerializer(serializers.ModelSerializer):
    order_count = serializers.IntegerField(read_only=True)
    total_spent = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    orders = serializers.SerializerMethodField()

    class Meta:
        model = Customer
        fields = ["id", "full_name", "email", "phone", "created_at", "order_count", "total_spent", "orders"]

    def get_orders(self, obj):
        if not self.context.get("detail"):
            return None
        return [{"number": o.number, "total": o.total, "status": o.status, "created_at": o.created_at}
                for o in obj.orders.all()]
