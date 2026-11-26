import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import ProductCard from "../../components/ProductCard";
import QuickView from "../../components/QuickView";
import { EmptyState, PageLoader } from "../../components/ui";
import { useCategories, useProducts } from "../../hooks/useStore";
import type { Product } from "../../types";

export default function Shop() {
  const [params, setParams] = useSearchParams();
  const { data: categories } = useCategories();
  const [quick, setQuick] = useState<Product | null>(null);
  const get = (k: string) => params.get(k) || "";
  const page = get("page") || "1";
  const query = useProducts({
    search: get("search"),
    category: get("category"),
    min_price: get("min_price"),
    max_price: get("max_price"),
    ordering: get("ordering"),
    featured: get("featured"),
    bestseller: get("bestseller"),
    page,
  });

  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    if (k !== "page") next.delete("page");
    setParams(next);
  };

  const title = get("search")
    ? `Results for "${get("search")}"`
    : categories?.find((c) => c.slug === get("category"))?.name || "All products";
  const total = query.data?.count ?? 0;
  const pages = Math.max(1, Math.ceil(total / 24));

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-1 text-sm text-gray-500">{total} products</p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[220px_1fr]">
        <aside className="space-y-6">
          <div>
            <p className="label">Category</p>
            <div className="flex flex-wrap gap-2 lg:flex-col lg:items-start">
              <button onClick={() => set("category", "")} className={`text-sm ${!get("category") ? "font-semibold" : "text-gray-600"}`}>
                All
              </button>
              {categories?.map((c) => (
                <button
                  key={c.id}
                  onClick={() => set("category", c.slug)}
                  className={`text-sm ${get("category") === c.slug ? "font-semibold" : "text-gray-600 hover:text-gray-900"}`}
                >
                  {c.name} <span className="text-gray-400">({c.product_count})</span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="label">Price (TZS)</p>
            <div className="flex gap-2">
              <input type="number" min={0} placeholder="Min" defaultValue={get("min_price")} onBlur={(e) => set("min_price", e.target.value)} className="input" />
              <input type="number" min={0} placeholder="Max" defaultValue={get("max_price")} onBlur={(e) => set("max_price", e.target.value)} className="input" />
            </div>
          </div>
          <div>
            <p className="label">Sort by</p>
            <select value={get("ordering")} onChange={(e) => set("ordering", e.target.value)} className="input">
              <option value="">Featured</option>
              <option value="newest">Newest</option>
              <option value="price">Price: low to high</option>
              <option value="-price">Price: high to low</option>
              <option value="name">Name</option>
            </select>
          </div>
          {[...params.keys()].length > 0 && (
            <button onClick={() => setParams({})} className="text-sm text-gray-600 underline">
              Clear all filters
            </button>
          )}
        </aside>

        <div>
          {query.isLoading ? (
            <PageLoader />
          ) : query.data?.results.length ? (
            <>
              <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3">
                {query.data.results.map((p) => (
                  <ProductCard key={p.id} product={p} onQuickView={setQuick} />
                ))}
              </div>
              {pages > 1 && (
                <div className="mt-10 flex justify-center gap-2">
                  {Array.from({ length: pages }, (_, i) => String(i + 1)).map((n) => (
                    <button key={n} onClick={() => set("page", n)} className={n === page ? "btn-primary" : "btn-secondary"}>
                      {n}
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <EmptyState title="No products found">Try a different search or remove some filters.</EmptyState>
          )}
        </div>
      </div>
      <QuickView product={quick} onClose={() => setQuick(null)} />
    </div>
  );
}
