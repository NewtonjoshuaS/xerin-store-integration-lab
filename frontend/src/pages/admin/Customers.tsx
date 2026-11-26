import { useQuery } from "@tanstack/react-query";
import { Search, X } from "lucide-react";
import { Link } from "react-router-dom";
import { useState } from "react";
import { EmptyState, PageLoader, StatusBadge } from "../../components/ui";
import { formatDate, formatTZS } from "../../lib/format";
import { api } from "../../services/api";
import type { Customer, Paginated } from "../../types";

function CustomerDrawer({ id, onClose }: { id: number; onClose: () => void }) {
  const { data: c } = useQuery({ queryKey: ["admin-customer", id], queryFn: async () => (await api.get<Customer>(`/admin/customers/${id}/`)).data });
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={onClose}>
      <div className="h-full w-full max-w-md overflow-y-auto bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{c?.full_name || "Customer"}</h2>
          <button onClick={onClose} aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        {!c ? <PageLoader /> : (
          <>
            <dl className="mt-4 space-y-2 text-sm">
              <div><dt className="text-gray-500">Email</dt><dd>{c.email}</dd></div>
              <div><dt className="text-gray-500">Phone</dt><dd>{c.phone}</dd></div>
              <div><dt className="text-gray-500">Customer since</dt><dd>{formatDate(c.created_at, false)}</dd></div>
              <div><dt className="text-gray-500">Total spent</dt><dd>{formatTZS(c.total_spent)}</dd></div>
            </dl>
            <h3 className="mt-6 font-semibold">Order history</h3>
            <ul className="mt-2 divide-y divide-gray-100 text-sm">
              {c.orders?.map((o) => (
                <li key={o.number}>
                  <Link to={`/admin/orders?search=${o.number}`} className="flex justify-between py-2.5">
                    <span>{o.number}<span className="block text-xs text-gray-500">{formatDate(o.created_at)}</span></span>
                    <span className="text-right">{formatTZS(o.total)}<span className="block"><StatusBadge status={o.status} /></span></span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}

export default function Customers() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<number | null>(null);
  const { data, isLoading } = useQuery({
    queryKey: ["admin-customers", search, page],
    queryFn: async () => (await api.get<Paginated<Customer>>("/admin/customers/", { params: { search, page } })).data,
  });
  const pages = Math.max(1, Math.ceil((data?.count || 0) / 24));
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Customers</h1>
      <div className="card">
        <div className="border-b border-gray-200 p-4">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input className="input pl-9" placeholder="Search name, email or phone" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
        </div>
        {isLoading ? <PageLoader /> : !data?.results.length ? (
          <div className="p-6"><EmptyState title="No customers yet">Customers appear here after their first order.</EmptyState></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                <tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Contact</th><th className="px-4 py-3">Orders</th><th className="px-4 py-3">Total spent</th><th className="px-4 py-3">Since</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {data.results.map((c) => (
                  <tr key={c.id} className="cursor-pointer hover:bg-gray-50" onClick={() => setOpen(c.id)}>
                    <td className="px-4 py-3 font-medium">{c.full_name}</td>
                    <td className="px-4 py-3">{c.email}<p className="text-xs text-gray-500">{c.phone}</p></td>
                    <td className="px-4 py-3">{c.order_count}</td>
                    <td className="px-4 py-3">{formatTZS(c.total_spent)}</td>
                    <td className="px-4 py-3 text-gray-600">{formatDate(c.created_at, false)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <div className="flex justify-end gap-2 border-t border-gray-200 p-4">
            <button className="btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <button className="btn-secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        )}
      </div>
      {open && <CustomerDrawer id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
