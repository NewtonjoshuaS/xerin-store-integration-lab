from django.db.models import Count, Q, Sum
from django.db.models.functions import TruncDate
from django.utils import timezone
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAdminUser
from rest_framework.response import Response

from apps.catalog.models import Product

from .models import Customer, Order
from .serializers import CheckoutSerializer, CustomerSerializer, OrderSerializer


@api_view(["POST"])
@permission_classes([AllowAny])
def checkout(request):
    s = CheckoutSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    order = s.save()
    return Response(OrderSerializer(order).data, status=status.HTTP_201_CREATED)


@api_view(["GET"])
@permission_classes([AllowAny])
def order_lookup(request, number):
    """Order confirmation lookup; requires the matching email so order numbers alone leak nothing."""
    email = request.query_params.get("email", "").lower()
    order = Order.objects.filter(number=number, email=email).prefetch_related("items").first()
    if not order:
        return Response({"detail": "Order not found."}, status=404)
    return Response(OrderSerializer(order).data)


class AdminOrderViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin,
                        viewsets.GenericViewSet):
    serializer_class = OrderSerializer
    permission_classes = [IsAdminUser]

    def get_queryset(self):
        qs = Order.objects.prefetch_related("items")
        p = self.request.query_params
        if p.get("status"):
            qs = qs.filter(status=p["status"])
        if p.get("search"):
            s = p["search"].strip()
            qs = qs.filter(Q(number__icontains=s) | Q(full_name__icontains=s) | Q(email__icontains=s) | Q(phone__icontains=s))
        if p.get("date_from"):
            qs = qs.filter(created_at__date__gte=p["date_from"])
        if p.get("date_to"):
            qs = qs.filter(created_at__date__lte=p["date_to"])
        return qs


class AdminCustomerViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = CustomerSerializer
    permission_classes = [IsAdminUser]

    def get_queryset(self):
        qs = Customer.objects.annotate(order_count=Count("orders"), total_spent=Sum("orders__total"))
        s = self.request.query_params.get("search", "").strip()
        if s:
            qs = qs.filter(Q(full_name__icontains=s) | Q(email__icontains=s) | Q(phone__icontains=s))
        return qs

    def get_serializer_context(self):
        return {**super().get_serializer_context(), "detail": self.action == "retrieve"}


@api_view(["GET"])
@permission_classes([IsAdminUser])
def dashboard_stats(request):
    products = Product.objects.aggregate(
        total=Count("id"),
        published=Count("id", filter=Q(status="published")),
        draft=Count("id", filter=Q(status="draft")),
        low_stock=Count("id", filter=Q(quantity__lt=5, status="published")),
    )
    orders = Order.objects.aggregate(
        total=Count("id"),
        pending=Count("id", filter=Q(status="pending")),
        completed=Count("id", filter=Q(status="completed")),
    )
    orders["revenue"] = Order.objects.exclude(status="cancelled").aggregate(r=Sum("total"))["r"]
    since = timezone.now() - timezone.timedelta(days=13)
    daily = (Order.objects.filter(created_at__gte=since).exclude(status="cancelled")
             .annotate(day=TruncDate("created_at")).values("day")
             .annotate(total=Sum("total"), count=Count("id")).order_by("day"))
    recent = OrderSerializer(Order.objects.prefetch_related("items")[:5], many=True).data
    return Response({
        "products": products,
        "orders": {**orders, "revenue": orders["revenue"] or 0},
        "customers": Customer.objects.count(),
        "sales_by_day": list(daily),
        "recent_orders": recent,
    })
