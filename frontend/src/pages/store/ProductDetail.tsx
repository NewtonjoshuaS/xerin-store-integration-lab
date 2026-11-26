import { useQuery } from "@tanstack/react-query";
import { Minus, Plus, ShoppingBag } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import ProductCard, { ProductImg } from "../../components/ProductCard";
import { EmptyState, PageLoader } from "../../components/ui";
import { useCart } from "../../contexts/CartContext";
import { useToast } from "../../contexts/ToastContext";
import { discountPercent, formatTZS } from "../../lib/format";
import { api } from "../../services/api";
import type { Product } from "../../types";

export default function ProductDetail() {
  const { slug } = useParams();
  const { add, lines } = useCart();
  const toast = useToast();
  const nav = useNavigate();
  const [qty, setQty] = useState(1);
  const [active, setActive] = useState(0);

  const { data: p, isLoading, isError } = useQuery({
    queryKey: ["product", slug],
    queryFn: async () => (await api.get<Product>(`/products/${slug}/`)).data,
  });
  const related = useQuery({
    queryKey: ["related", slug],
    queryFn: async () => (await api.get<Product[]>(`/products/${slug}/related/`)).data,
    enabled: !!p,
  });

  if (isLoading) return <PageLoader />;
  if (isError || !p)
    return (
      <div className="mx-auto max-w-3xl px-4 py-20">
        <EmptyState title="Product not found">
          <Link to="/shop" className="underline">Back to shop</Link>
        </EmptyState>
      </div>
    );

  const inCart = lines.find((l) => l.productId === p.id)?.quantity || 0;
  const available = Math.max(0, p.quantity - inCart);
  const off = discountPercent(p.price, p.compare_at_price);
  const specs = Object.entries(p.specifications || {});

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <nav className="mb-6 text-sm text-gray-500">
        <Link to="/" className="hover:text-gray-900">Home</Link> /{" "}
        {p.category && (
          <>
            <Link to={`/shop?category=${p.category.slug}`} className="hover:text-gray-900">{p.category.name}</Link> /{" "}
          </>
        )}
        <span className="text-gray-900">{p.name}</span>
      </nav>

      <div className="grid gap-10 md:grid-cols-2">
        <div>
          <ProductImg src={p.images[active]?.url} alt={p.name} className="aspect-square w-full rounded-2xl bg-gray-100 object-cover" />
          {p.images.length > 1 && (
            <div className="mt-3 grid grid-cols-5 gap-2">
              {p.images.map((img, i) => (
                <button key={img.id} onClick={() => setActive(i)} className={`overflow-hidden rounded-lg border-2 ${i === active ? "border-gray-900" : "border-transparent"}`}>
                  <ProductImg src={img.url} alt={img.alt_text || p.name} className="aspect-square w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <p className="text-sm uppercase tracking-wide text-gray-500">{p.category?.name}</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">{p.name}</h1>
          <div className="mt-4 flex items-baseline gap-3">
            <span className="text-2xl font-semibold">{formatTZS(p.price)}</span>
            {p.compare_at_price && <span className="text-gray-400 line-through">{formatTZS(p.compare_at_price)}</span>}
            {off && <span className="badge bg-red-600 text-white">Save {off}%</span>}
          </div>
          <p className={`mt-3 text-sm ${p.in_stock ? "text-green-700" : "text-red-600"}`}>
            {p.in_stock ? `${p.quantity} in stock` : "Out of stock"}
          </p>
          <p className="mt-6 whitespace-pre-line leading-relaxed text-gray-700">{p.description}</p>

          {p.in_stock && (
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <div className="flex items-center rounded-lg border border-gray-300">
                <button className="p-3 disabled:opacity-30" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="Decrease">
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-10 text-center font-medium">{qty}</span>
                <button className="p-3 disabled:opacity-30" onClick={() => setQty((q) => Math.min(available, q + 1))} disabled={qty >= available} aria-label="Increase">
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <button
                className="btn-primary flex-1 py-3"
                disabled={available < 1}
                onClick={() => {
                  add(p, qty);
                  toast("success", `${qty} × ${p.name} added to cart`);
                }}
              >
                <ShoppingBag className="h-4 w-4" /> {available < 1 ? "Max quantity in cart" : "Add to cart"}
              </button>
              <button
                className="btn-secondary py-3"
                disabled={available < 1}
                onClick={() => {
                  add(p, qty);
                  nav("/checkout");
                }}
              >
                Buy now
              </button>
            </div>
          )}

          {specs.length > 0 && (
            <div className="mt-10">
              <h2 className="font-semibold">Specifications</h2>
              <dl className="mt-3 divide-y divide-gray-100 rounded-lg border border-gray-200 text-sm">
                <div className="grid grid-cols-2 px-4 py-2.5">
                  <dt className="text-gray-500">SKU</dt>
                  <dd>{p.sku}</dd>
                </div>
                {specs.map(([k, v]) => (
                  <div key={k} className="grid grid-cols-2 px-4 py-2.5">
                    <dt className="text-gray-500">{k}</dt>
                    <dd>{String(v)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      </div>

      {!!related.data?.length && (
        <section className="mt-20">
          <h2 className="mb-6 text-2xl font-semibold tracking-tight">You may also like</h2>
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
            {related.data.map((r) => (
              <ProductCard key={r.id} product={r} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
