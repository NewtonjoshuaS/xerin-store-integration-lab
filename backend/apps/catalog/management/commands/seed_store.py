import os
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.catalog.models import Category, Product, ProductImage, StoreSettings

U = "https://images.unsplash.com/photo-{}?auto=format&fit=crop&w=900&q=80"

PRODUCTS = [
    # sku, name, category, price, compare, qty, featured, bestseller, image id, description, specs
    ("AUD-001", "Studio Wireless Headphones", "Electronics", 289000, 349000, 24, True, True, "1505740420928-5e560c06d30e",
     "Over-ear wireless headphones with active noise cancellation and 30-hour battery life.",
     {"Battery": "30 hours", "Connectivity": "Bluetooth 5.3", "Weight": "250 g"}),
    ("WAT-002", "Minimalist Analog Watch", "Accessories", 185000, None, 15, True, False, "1523275335684-37898b6baf30",
     "Stainless steel case, sapphire-coated glass and a genuine leather strap.",
     {"Case": "40 mm", "Water resistance": "5 ATM", "Strap": "Leather"}),
    ("SHO-003", "Everyday Running Sneakers", "Footwear", 145000, 175000, 40, True, True, "1542291026-7eec264c27ff",
     "Breathable mesh upper with responsive foam cushioning for daily runs.",
     {"Upper": "Engineered mesh", "Sole": "Rubber", "Sizes": "39-46"}),
    ("CAM-004", "Instant Film Camera", "Electronics", 320000, None, 8, False, False, "1526170375885-4d8ecf77b99f",
     "Print memories instantly with automatic exposure and a built-in flash.",
     {"Film": "Instant mini", "Flash": "Auto", "Power": "2x AA"}),
    ("SUN-005", "Classic Sunglasses", "Accessories", 65000, 85000, 60, False, True, "1572635196237-14b3f281503f",
     "UV400 polarised lenses in a lightweight acetate frame.",
     {"Lens": "Polarised UV400", "Frame": "Acetate"}),
    ("BAG-006", "Urban Travel Backpack", "Bags", 129000, None, 30, True, False, "1553062407-98eeb64c6a62",
     "Water-resistant 25L backpack with a padded 15-inch laptop sleeve.",
     {"Capacity": "25 L", "Laptop": "Up to 15 in", "Material": "Recycled polyester"}),
    ("FRA-007", "Amber Eau de Parfum", "Beauty", 98000, 120000, 20, False, True, "1541643600914-78b084683601",
     "Warm amber and vanilla notes with a long-lasting finish.", {"Volume": "100 ml", "Family": "Oriental"}),
    ("PHN-008", "Smartphone 128GB", "Electronics", 950000, 1050000, 12, True, True, "1511707171634-5f897ff02aa9",
     "6.4-inch OLED display, dual camera and all-day battery.",
     {"Storage": "128 GB", "Display": "6.4 in OLED", "Battery": "4500 mAh"}),
    ("LAP-009", "Ultrabook 14\"", "Electronics", 2350000, None, 5, False, False, "1496181133206-80ce9b88a853",
     "Lightweight aluminium laptop with 16GB RAM and 512GB SSD.",
     {"RAM": "16 GB", "Storage": "512 GB SSD", "Weight": "1.2 kg"}),
    ("HOM-010", "Ceramic Coffee Mug Set", "Home", 42000, None, 80, False, False, "1514228742587-6b1558fcca3d",
     "Set of two hand-glazed stoneware mugs, dishwasher safe.", {"Capacity": "350 ml", "Pieces": "2"}),
    ("HOM-011", "Indoor Plant & Pot", "Home", 55000, 65000, 18, False, False, "1485955900006-10f4d324d411",
     "Easy-care indoor plant supplied in a matte ceramic pot.", {"Height": "45 cm", "Pot": "Ceramic"}),
    ("APP-012", "Organic Cotton T-Shirt", "Apparel", 35000, None, 120, False, True, "1521572163474-6864f9cf17ab",
     "Soft, breathable organic cotton tee with a relaxed fit.", {"Material": "100% organic cotton", "Fit": "Relaxed"}),
    ("HOM-013", "Arc Desk Lamp", "Home", 78000, None, 0, False, False, "1507473885765-e6ed057f782c",
     "Adjustable desk lamp with warm LED light. Currently out of stock.", {"Bulb": "LED 9W", "Colour": "Matte black"}),
    ("SHO-014", "Leather Chelsea Boots", "Footwear", 210000, 260000, 14, True, False, "1549298916-b41d501d3772",
     "Full-grain leather boots with elastic side panels and a durable sole.", {"Upper": "Full-grain leather"}),
    ("BEA-015", "Daily Skincare Set", "Beauty", 76000, None, 35, False, False, "1556228578-8c89e6adf883",
     "Cleanser, toner and moisturiser for a simple daily routine.", {"Items": "3", "Skin type": "All"}),
    ("AUD-016", "Portable Bluetooth Speaker", "Electronics", 115000, 139000, 26, False, True, "1608043152269-423dbba4e7e1",
     "Waterproof speaker with 360° sound and 12-hour playtime.", {"Battery": "12 hours", "Rating": "IPX7"}),
]


class Command(BaseCommand):
    help = "Seed categories, sample products, store settings and an admin user (idempotent)."

    def add_arguments(self, parser):
        parser.add_argument("--force-products", action="store_true",
                            help="Reset the sample products to their seed values even if the catalog has data.")

    @transaction.atomic
    def handle(self, *args, **opts):
        """Safe to run on every deploy: sample products are only added to an empty catalog (or with
        --force-products), so admin edits are never overwritten; the admin user is created only if missing."""
        StoreSettings.load()
        if opts["force_products"] or not Product.objects.exists():
            cats = {}
            for sku, name, cat, price, compare, qty, featured, best, img, desc, specs in PRODUCTS:
                cats.setdefault(cat, Category.objects.get_or_create(name=cat)[0])
                p, created = Product.objects.update_or_create(sku=sku, defaults=dict(
                    name=name, category=cats[cat], price=Decimal(price),
                    compare_at_price=Decimal(compare) if compare else None, quantity=qty, is_featured=featured,
                    is_bestseller=best, description=desc, specifications=specs, status=Product.Status.PUBLISHED))
                if created or not p.images.exists():
                    ProductImage.objects.create(product=p, image_url=U.format(img), alt_text=name)
            self.stdout.write(self.style.SUCCESS(f"Seeded {len(PRODUCTS)} products in {len(cats)} categories."))
        else:
            self.stdout.write("Catalog already has products; sample products skipped.")
        User = get_user_model()
        username = os.getenv("ADMIN_USERNAME", "admin")
        password = os.getenv("ADMIN_PASSWORD", "ChangeMe-Admin-2026")
        if not User.objects.filter(username=username).exists():
            User.objects.create_superuser(username=username, email=os.getenv("ADMIN_EMAIL", "admin@example.com"),
                                          password=password)
            self.stdout.write(self.style.WARNING(f"Created admin '{username}'. Change the password after first login."))
