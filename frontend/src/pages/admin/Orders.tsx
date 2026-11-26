import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { EmptyState, PageLoader, StatusBadge } from "../../components/ui";
import { formatDate, formatTZS } from "../../lib/format";
import { api } from "../../services/api";
import type { Order, Paginated } from "../../types";

export default function Orders() {
  const [params] = useSearchParams();
  const [f, setF] = useState({ search: params.get("search") || "", status: "", date_from: "", date_to: "" });
  const [page, setPage] = useState(1);
  const { data, isLoading } = useQuery({
    queryKey: ["admin-orders", f, page],
    queryFn: async () => (await api.get<Paginated<Order>>("/admin/orders/", { params: { ...f, page } })).data,
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => { setF({ ...f, [k]: e.target.value }); setPage(1); };
  const pages = Math.max(1, Math.ceil((data?.count || 0) / 24));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Orders</h1>
      <div className="card">
        <div className="grid gap-3 border-b border-gray-200 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input className="input pl-9" placeholder="Order #, name, email, phone" value={f.search} onChange={set("search")} />
          </div>
          <select className="input" value={f.status} onChange={set("status")}>
            <option value="">All statuses</option>
            {["pending", "confirmed", "shipped", "completed", "cancelled"].map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
          </select>
          <input type="date" className="input" value={f.date_from} onChange={set("date_from")} aria-label="From date" />
          <input type="date" className="input" value={f.date_to} onChange={set("date_to")} aria-label="To date" />
        </div>
        {isLoading ? <PageLoader /> : !data?.results.length ? (
          <div className="p-6"><EmptyState title="No orders found" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3">Order</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Payment</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {data.results.map((o) => (
                  <tr key={o.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3"><Link to={`/admin/orders/${o.id}`} className="font-medium hover:underline">{o.number}</Link></td>
                    <td className="px-4 py-3 text-gray-600">{formatDate(o.created_at)}</td>
                    <td className="px-4 py-3">{o.full_name}<p className="text-xs text-gray-500">{o.email}</p></td>
                    <td className="px-4 py-3 text-gray-600">{o.payment_method === "cod" ? "Cash on Delivery" : "Online (placeholder)"}</td>
                    <td className="px-4 py-3"><StatusBadge status={o.status} /></td>
                    <td className="px-4 py-3 text-right font-medium">{formatTZS(o.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <div className="flex items-center justify-between border-t border-gray-200 p-4 text-sm">
            <span className="text-gray-500">Page {page} of {pages}</span>
            <div className="flex gap-2">
              <button className="btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
              <button className="btn-secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
