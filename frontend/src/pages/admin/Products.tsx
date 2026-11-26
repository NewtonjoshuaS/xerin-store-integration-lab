import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ProductImg } from "../../components/ProductCard";
import { ConfirmDialog, EmptyState, PageLoader, StatusBadge } from "../../components/ui";
import { useToast } from "../../contexts/ToastContext";
import { formatTZS } from "../../lib/format";
import { api, errorMessage } from "../../services/api";
import type { Paginated, Product } from "../../types";

export default function Products() {
  const qc = useQueryClient();
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [toDelete, setToDelete] = useState<Product | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-products", search, status, page],
    queryFn: async () => (await api.get<Paginated<Product>>("/admin/products/", { params: { search, status, page } })).data,
  });

  const del = useMutation({
    mutationFn: (id: number) => api.delete(`/admin/products/${id}/`),
    onSuccess: () => {
      toast("success", "Product deleted");
      setToDelete(null);
      qc.invalidateQueries({ queryKey: ["admin-products"] });
    },
    onError: (e) => toast("error", errorMessage(e)),
  });

  const push = useMutation({
    mutationFn: async (id: number) => (await api.post(`/integration/products/${id}/push/`)).data,
    onSuccess: (r: any) => {
      const s = r.sync.status;
      toast(s === "synced" ? "success" : "error", s === "synced" ? "Synced to Xerin" : `Xerin sync ${s.replace("_", " ")}: ${r.sync.last_error}`);
      qc.invalidateQueries({ queryKey: ["admin-products"] });
    },
    onError: (e) => toast("error", errorMessage(e)),
  });

  const pages = Math.max(1, Math.ceil((data?.count || 0) / 24));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Products</h1>
        <Link to="/admin/products/new" className="btn-primary"><Plus className="h-4 w-4" /> Add product</Link>
      </div>
      <div className="card">
        <div className="flex flex-wrap gap-3 border-b border-gray-200 p-4">
          <div className="relative min-w-60 flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input className="input pl-9" placeholder="Search name or SKU" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <select className="input w-44" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">All statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>
        </div>
        {isLoading ? <PageLoader /> : !data?.results.length ? (
          <div className="p-6"><EmptyState title="No products found" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Stock</th>
                  <th className="px-4 py-3">Xerin sync</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {data.results.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <ProductImg src={p.images[0]?.url} alt="" className="h-10 w-10 rounded-md bg-gray-100 object-cover" />
                        <div>
                          <Link to={`/admin/products/${p.id}`} className="font-medium hover:underline">{p.name}</Link>
                          <p className="text-xs text-gray-500">{p.sku} · {p.category?.name || "Uncategorised"}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={p.status} /></td>
                    <td className="px-4 py-3">{formatTZS(p.price)}</td>
                    <td className={`px-4 py-3 ${p.quantity === 0 ? "text-red-600" : p.quantity < 5 ? "text-amber-600" : ""}`}>{p.quantity}</td>
                    <td className="px-4 py-3" title={p.sync?.last_error || ""}><StatusBadge status={p.sync?.status || "not_synced"} /></td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <button onClick={() => push.mutate(p.id)} disabled={push.isPending} className="rounded-lg p-2 text-gray-600 hover:bg-gray-100" title="Push to Xerin">
                          <RefreshCw className={`h-4 w-4 ${push.isPending && push.variables === p.id ? "animate-spin" : ""}`} />
                        </button>
                        <Link to={`/admin/products/${p.id}`} className="rounded-lg p-2 text-gray-600 hover:bg-gray-100" title="Edit"><Pencil className="h-4 w-4" /></Link>
                        <button onClick={() => setToDelete(p)} className="rounded-lg p-2 text-red-600 hover:bg-red-50" title="Delete"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </td>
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
      <ConfirmDialog
        open={!!toDelete}
        title="Delete product?"
        message={`"${toDelete?.name}" will be permanently deleted. Consider archiving it instead to keep it in order history.`}
        confirmLabel="Delete"
        busy={del.isPending}
        onCancel={() => setToDelete(null)}
        onConfirm={() => toDelete && del.mutate(toDelete.id)}
      />
    </div>
  );
}
