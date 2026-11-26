import { Menu, Search, ShoppingBag, User, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useCart } from "../contexts/CartContext";
import { useCategories, useStoreSettings } from "../hooks/useStore";

export default function StoreLayout() {
  const { data: settings } = useStoreSettings();
  const { data: categories } = useCategories();
  const { count } = useCart();
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [menu, setMenu] = useState(false);
  const name = settings?.store_name || "Xerin Lab Store";

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setMenu(false);
    nav(`/shop?search=${encodeURIComponent(q.trim())}`);
  };

  return (
    <div className="flex min-h-screen flex-col">
      <div className="bg-gray-900 px-4 py-2 text-center text-xs text-gray-100">
        Free delivery in Dar es Salaam on orders over TZS 200,000 · Cash on Delivery available
      </div>
      <header className="sticky top-0 z-40 border-b border-gray-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
          <button className="md:hidden" onClick={() => setMenu((m) => !m)} aria-label="Menu">
            {menu ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
          <Link to="/" className="flex items-center gap-2 text-lg font-bold tracking-tight">
            {settings?.logo_url ? (
              <img src={settings.logo_url} alt="" className="h-8 w-8 rounded object-cover" />
            ) : (
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gray-900 text-sm text-white">
                {name[0]}
              </span>
            )}
            <span className="hidden sm:inline">{name}</span>
          </Link>
          <form onSubmit={submit} className="relative mx-auto hidden w-full max-w-md md:block">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search products"
              className="input rounded-full pl-9"
            />
          </form>
          <nav className="ml-auto flex items-center gap-1">
            <Link to="/admin" className="rounded-full p-2 hover:bg-gray-100" aria-label="Account">
              <User className="h-5 w-5" />
            </Link>
            <Link to="/cart" className="relative rounded-full p-2 hover:bg-gray-100" aria-label="Cart">
              <ShoppingBag className="h-5 w-5" />
              {count > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-gray-900 px-1 text-[11px] font-semibold text-white">
                  {count}
                </span>
              )}
            </Link>
          </nav>
        </div>
        <div className="hidden border-t border-gray-100 md:block">
          <div className="mx-auto flex max-w-7xl gap-6 overflow-x-auto px-6 py-2.5 text-sm">
            <NavLink to="/shop" end className={({ isActive }) => (isActive ? "font-semibold" : "text-gray-600 hover:text-gray-900")}>
              All products
            </NavLink>
            {categories?.map((c) => (
              <Link key={c.id} to={`/shop?category=${c.slug}`} className="whitespace-nowrap text-gray-600 hover:text-gray-900">
                {c.name}
              </Link>
            ))}
          </div>
        </div>
        {menu && (
          <div className="border-t border-gray-100 px-4 py-4 md:hidden">
            <form onSubmit={submit} className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products" className="input pl-9" />
            </form>
            <div className="mt-3 flex flex-col gap-2 text-sm">
              <Link to="/shop" onClick={() => setMenu(false)}>All products</Link>
              {categories?.map((c) => (
                <Link key={c.id} to={`/shop?category=${c.slug}`} onClick={() => setMenu(false)} className="text-gray-600">
                  {c.name}
                </Link>
              ))}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="mt-20 border-t border-gray-200 bg-gray-50">
        <div className="mx-auto grid max-w-7xl gap-8 px-6 py-12 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="font-semibold">{name}</p>
            <p className="mt-2 text-sm text-gray-600">{settings?.description}</p>
          </div>
          <div>
            <p className="text-sm font-semibold">Shop</p>
            <ul className="mt-3 space-y-2 text-sm text-gray-600">
              <li><Link to="/shop">All products</Link></li>
              {categories?.slice(0, 4).map((c) => (
                <li key={c.id}><Link to={`/shop?category=${c.slug}`}>{c.name}</Link></li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-sm font-semibold">Delivery</p>
            <p className="mt-3 text-sm text-gray-600">{settings?.delivery_info}</p>
          </div>
          <div>
            <p className="text-sm font-semibold">Contact</p>
            <ul className="mt-3 space-y-2 text-sm text-gray-600">
              <li>{settings?.contact_email}</li>
              <li>{settings?.contact_phone}</li>
              <li>{settings?.address}</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-gray-200 py-5 text-center text-xs text-gray-500">
          © {new Date().getFullYear()} {name}. Prices in {settings?.currency || "TZS"}.
        </div>
      </footer>
    </div>
  );
}
