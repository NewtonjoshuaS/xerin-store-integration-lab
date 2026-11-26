import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { PageLoader, StatCard, StatusBadge } from "../../components/ui";
import { formatDate, formatTZS } from "../../lib/format";
import { api } from "../../services/api";
import type { Order } from "../../types";

interface Stats {
  products: { total: number; published: number; draft: number; low_stock: number };
  orders: { total: number; pending: number; completed: number; revenue: string | number };
  customers: number;
  sales_by_day: { day: string; total: string; count: number }[];
  recent_orders: Order[];
}

function SalesChart({ data }: { data: Stats["sales_by_day"] }) {
  // Fill the last 14 days so empty days render as zero bars.
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - 13 + i);
    const key = d.toISOString().slice(0, 10);
    const hit = data.find((x) => x.day === key);
    return { key, label: d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }), total: hit ? parseFloat(hit.total) : 0, count: hit?.count || 0 };
  });
  const max = Math.max(1, ...days.map((d) => d.total));
  return (
    <div className="flex h-48 items-end gap-1.5">
      {days.map((d) => (
        <div key={d.key} className="group flex flex-1 flex-col items-center gap-1">
          <div className="relative flex w-full flex-1 items-end">
            <div className="w-full rounded-t bg-gray-900 transition group-hover:bg-gray-700" style={{ height: `${(d.total / max) * 100}%`, minHeight: d.total ? 4 : 1 }} />
            <div className="pointer-events-none absolute -top-8 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded bg-gray-900 px-2 py-1 text-[11px] text-white group-hover:block">
              {formatTZS(d.total)} · {d.count} orders
            </div>
          </div>
          <span className="text-[10px] text-gray-400">{d.label.split(" ")[0]}</span>
        </div>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const { data, isLoading } = useQuery({ queryKey: ["admin-stats"], queryFn: async () => (await api.get<Stats>("/admin/stats/")).data });
  if (isLoading || !data) return <PageLoader />;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total sales" value={formatTZS(data.orders.revenue)} hint="Excludes cancelled orders" />
        <StatCard label="Orders" value={data.orders.total} hint={`${data.orders.pending} pending · ${data.orders.completed} completed`} />
        <StatCard label="Products" value={data.products.total} hint={`${data.products.published} published · ${data.products.draft} draft`} />
        <StatCard label="Customers" value={data.customers} hint={`${data.products.low_stock} products low on stock`} />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
        <div className="card p-6">
          <h2 className="font-semibold">Sales — last 14 days</h2>
          <div className="mt-6"><SalesChart data={data.sales_by_day} /></div>
        </div>
        <div className="card p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Recent orders</h2>
            <Link to="/admin/orders" className="text-sm text-gray-500 hover:text-gray-900">View all</Link>
          </div>
          <ul className="mt-4 divide-y divide-gray-100">
            {data.recent_orders.length === 0 && <li className="py-6 text-center text-sm text-gray-500">No orders yet.</li>}
            {data.recent_orders.map((o) => (
              <li key={o.id}>
                <Link to={`/admin/orders/${o.id}`} className="flex items-center justify-between py-3 text-sm hover:bg-gray-50">
                  <div>
                    <p className="font-medium">{o.number}</p>
                    <p className="text-xs text-gray-500">{o.full_name} · {formatDate(o.created_at)}</p>
                  </div>
                  <div className="text-right">
                    <p>{formatTZS(o.total)}</p>
                    <StatusBadge status={o.status} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
