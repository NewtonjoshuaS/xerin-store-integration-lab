import { ArrowRight, RotateCcw, ShieldCheck, Truck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import ProductCard, { ProductImg } from "../../components/ProductCard";
import QuickView from "../../components/QuickView";
import { PageLoader } from "../../components/ui";
import { useToast } from "../../contexts/ToastContext";
import { useCategories, useProducts, useStoreSettings } from "../../hooks/useStore";
import type { Product } from "../../types";

function Section({ title, link, products, onQuick }: { title: string; link: string; products?: Product[]; onQuick: (p: Product) => void }) {
  if (!products?.length) return null;
  return (
    <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <div className="mb-6 flex items-end justify-between">
        <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
        <Link to={link} className="flex items-center gap-1 text-sm font-medium text-gray-600 hover:text-gray-900">
          View all <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
        {products.map((p) => (
          <ProductCard key={p.id} product={p} onQuickView={onQuick} />
        ))}
      </div>
    </section>
  );
}

export default function Home() {
  const { data: settings } = useStoreSettings();
  const { data: categories } = useCategories();
  const featured = useProducts({ featured: "true", limit: "4" });
  const newest = useProducts({ ordering: "newest", limit: "4" });
  const best = useProducts({ bestseller: "true", limit: "4" });
  const [quick, setQuick] = useState<Product | null>(null);
  const toast = useToast();
  const [email, setEmail] = useState("");

  const hero = featured.data?.results[0];

  const subscribe = (e: FormEvent) => {
    e.preventDefault();
    toast("success", "Thanks! Newsletter sign-ups are recorded once an email provider is configured.");
    setEmail("");
  };

  return (
    <>
      <section className="bg-gradient-to-b from-gray-50 to-white">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 md:grid-cols-2 md:py-20">
          <div>
            <p className="text-sm font-medium uppercase tracking-widest text-gray-500">New season collection</p>
            <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">
              Everyday essentials, <br className="hidden sm:block" />
              delivered to your door.
            </h1>
            <p className="mt-4 max-w-lg text-gray-600">
              {settings?.description || "Quality products, delivered across Tanzania."} Shop electronics, fashion,
              beauty and home goods with Cash on Delivery.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/shop" className="btn-primary px-6 py-3">
                Shop now <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/shop?ordering=newest" className="btn-secondary px-6 py-3">
                New arrivals
              </Link>
            </div>
          </div>
          <div className="relative">
            {hero ? (
              <Link to={`/products/${hero.slug}`}>
                <ProductImg src={hero.images[0]?.url} alt={hero.name} className="aspect-[4/3] w-full rounded-2xl object-cover shadow-xl" />
              </Link>
            ) : (
              <div className="aspect-[4/3] w-full rounded-2xl bg-gray-100" />
            )}
          </div>
        </div>
      </section>

      <section className="border-y border-gray-100">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 text-sm sm:grid-cols-3 sm:px-6">
          {[
            [Truck, "Fast delivery", "1-3 days in Dar es Salaam"],
            [ShieldCheck, "Pay on delivery", "Cash on Delivery nationwide"],
            [RotateCcw, "Easy returns", "7-day return window"],
          ].map(([Icon, t, d]: any) => (
            <div key={t} className="flex items-center gap-3">
              <Icon className="h-6 w-6 text-gray-700" />
              <div>
                <p className="font-medium">{t}</p>
                <p className="text-gray-500">{d}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {featured.isLoading && <PageLoader />}
      <Section title="Featured products" link="/shop?featured=true" products={featured.data?.results} onQuick={setQuick} />

      {categories && categories.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <h2 className="mb-6 text-2xl font-semibold tracking-tight">Shop by category</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-7">
            {categories.map((c) => (
              <Link
                key={c.id}
                to={`/shop?category=${c.slug}`}
                className="card flex flex-col items-center justify-center px-3 py-6 text-center transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <span className="font-medium">{c.name}</span>
                <span className="mt-1 text-xs text-gray-500">{c.product_count} products</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <Section title="New arrivals" link="/shop?ordering=newest" products={newest.data?.results} onQuick={setQuick} />

      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl bg-gray-900 p-8 text-white">
            <p className="text-sm uppercase tracking-widest text-gray-400">Limited offer</p>
            <h3 className="mt-2 text-2xl font-semibold">Up to 20% off electronics</h3>
            <Link to="/shop?category=electronics" className="mt-6 inline-flex items-center gap-1 text-sm font-medium underline">
              Shop electronics <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="rounded-2xl bg-amber-50 p-8">
            <p className="text-sm uppercase tracking-widest text-amber-700">Fresh picks</p>
            <h3 className="mt-2 text-2xl font-semibold">Upgrade your home</h3>
            <Link to="/shop?category=home" className="mt-6 inline-flex items-center gap-1 text-sm font-medium underline">
              Shop home <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <Section title="Best sellers" link="/shop?bestseller=true" products={best.data?.results} onQuick={setQuick} />

      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="card flex flex-col items-center gap-4 px-6 py-12 text-center">
          <h3 className="text-2xl font-semibold">Join our newsletter</h3>
          <p className="max-w-md text-sm text-gray-600">Get new arrivals and exclusive offers in your inbox.</p>
          <form onSubmit={subscribe} className="flex w-full max-w-md gap-2">
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="input" />
            <button className="btn-primary">Subscribe</button>
          </form>
        </div>
      </section>

      <QuickView product={quick} onClose={() => setQuick(null)} />
    </>
  );
}
