import { Activity, ExternalLink, FlaskConical, History, LayoutDashboard, LogOut, Menu, Package, Settings, ShoppingCart, Users, X } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, NavLink, Outlet, useLocation } from "react-router-dom";
import { PageLoader } from "../components/ui";
import { useAuth } from "../contexts/AuthContext";

const NAV = [
  { section: "Store", items: [
    { to: "/admin", label: "Dashboard", icon: LayoutDashboard, end: true },
    { to: "/admin/products", label: "Products", icon: Package },
    { to: "/admin/orders", label: "Orders", icon: ShoppingCart },
    { to: "/admin/customers", label: "Customers", icon: Users },
    { to: "/admin/settings", label: "Settings", icon: Settings },
  ]},
  { section: "Xerin integration", items: [
    { to: "/integration", label: "Overview", icon: Activity, end: true },
    { to: "/integration/workspace", label: "API workspace", icon: FlaskConical },
    { to: "/integration/history", label: "Test history", icon: History },
  ]},
];

const LABELS: Record<string, string> = {
  admin: "Admin", products: "Products", orders: "Orders", customers: "Customers", settings: "Settings",
  integration: "Xerin integration", workspace: "API workspace", history: "Test history", new: "New",
};

export default function AdminLayout() {
  const { user, loading, logout } = useAuth();
  const loc = useLocation();
  const [open, setOpen] = useState(false);

  if (loading) return <PageLoader />;
  if (!user?.is_staff) return <Navigate to={`/admin/login?next=${encodeURIComponent(loc.pathname)}`} replace />;

  const crumbs = loc.pathname.split("/").filter(Boolean);

  return (
    <div className="flex min-h-screen bg-gray-50">
      <aside className={`fixed inset-y-0 left-0 z-40 w-64 transform border-r border-gray-200 bg-white transition md:static md:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex h-16 items-center justify-between border-b border-gray-200 px-5">
          <Link to="/admin" className="flex items-center gap-2 font-bold">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gray-900 text-sm text-white">X</span>
            Store Admin
          </Link>
          <button className="md:hidden" onClick={() => setOpen(false)}><X className="h-5 w-5" /></button>
        </div>
        <nav className="space-y-6 p-4">
          {NAV.map((g) => (
            <div key={g.section}>
              <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-gray-400">{g.section}</p>
              {g.items.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={() => setOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${isActive ? "bg-gray-900 text-white" : "text-gray-700 hover:bg-gray-100"}`
                  }
                >
                  <Icon className="h-4 w-4" /> {label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-black/30 md:hidden" onClick={() => setOpen(false)} />}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-4 border-b border-gray-200 bg-white px-4 sm:px-6">
          <button className="md:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <nav className="flex items-center gap-1.5 text-sm text-gray-500">
            {crumbs.map((c, i) => {
              const to = "/" + crumbs.slice(0, i + 1).join("/");
              const label = LABELS[c] || decodeURIComponent(c);
              return (
                <span key={to} className="flex items-center gap-1.5">
                  {i > 0 && <span>/</span>}
                  {i === crumbs.length - 1 ? <span className="text-gray-900">{label}</span> : <Link to={to} className="hover:text-gray-900">{label}</Link>}
                </span>
              );
            })}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <Link to="/" target="_blank" className="hidden items-center gap-1 text-gray-600 hover:text-gray-900 sm:flex">
              View store <ExternalLink className="h-3.5 w-3.5" />
            </Link>
            <span className="hidden text-gray-400 sm:inline">|</span>
            <span className="font-medium">{user.username}</span>
            <button onClick={logout} className="rounded-lg p-2 text-gray-600 hover:bg-gray-100" aria-label="Log out">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
