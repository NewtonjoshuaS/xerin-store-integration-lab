import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import { PageLoader, StatusBadge } from "../../components/ui";
import { useToast } from "../../contexts/ToastContext";
import { formatDate, formatTZS } from "../../lib/format";
import { api, errorMessage } from "../../services/api";
import type { Order, OrderStatus } from "../../types";

const STATUSES: OrderStatus[] = ["pending", "confirmed", "shipped", "completed", "cancelled"];

export default function OrderDetail() {
  const { id } = useParams();
  const qc = useQueryClient();
  const toast = useToast();
  const { data: o, isLoading } = useQuery({ queryKey: ["admin-order", id], queryFn: async () => (await api.get<Order>(`/admin/orders/${id}/`)).data });
  const update = useMutation({
    mutationFn: async (status: OrderStatus) => (await api.patch<Order>(`/admin/orders/${id}/`, { status })).data,
    onSuccess: (order) => {
      qc.setQueryData(["admin-order", id], order);
      qc.invalidateQueries({ queryKey: ["admin-orders"] });
      toast("success", `Order marked ${order.status}`);
    },
    onError: (e) => toast("error", errorMessage(e)),
  });

  if (isLoading || !o) return <PageLoader />;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Order {o.number}</h1>
          <p className="text-sm text-gray-500">{formatDate(o.created_at)}</p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={o.status} />
          <select className="input w-44" value={o.status} disabled={update.isPending} onChange={(e) => update.mutate(e.target.value as OrderStatus)} aria-label="Update status">
            {STATUSES.map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
          </select>
        </div>
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="card">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
              <tr><th className="px-4 py-3">Item</th><th className="px-4 py-3">Unit price</th><th className="px-4 py-3">Qty</th><th className="px-4 py-3 text-right">Total</th></tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {o.items.map((i) => (
                <tr key={i.id}>
                  <td className="px-4 py-3">{i.product_name}<p className="text-xs text-gray-500">{i.sku}</p></td>
                  <td className="px-4 py-3">{formatTZS(i.unit_price)}</td>
                  <td className="px-4 py-3">{i.quantity}</td>
                  <td className="px-4 py-3 text-right">{formatTZS(i.line_total)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="text-sm">
              <tr><td colSpan={3} className="px-4 pt-4 text-right text-gray-500">Subtotal</td><td className="px-4 pt-4 text-right">{formatTZS(o.subtotal)}</td></tr>
              <tr><td colSpan={3} className="px-4 py-1 text-right text-gray-500">Delivery</td><td className="px-4 py-1 text-right">{formatTZS(o.shipping)}</td></tr>
              <tr><td colSpan={3} className="px-4 pb-4 text-right font-semibold">Total</td><td className="px-4 pb-4 text-right font-semibold">{formatTZS(o.total)}</td></tr>
            </tfoot>
          </table>
        </div>
        <div className="space-y-6">
          <div className="card space-y-1 p-6 text-sm">
            <h2 className="mb-2 font-semibold">Customer</h2>
            <p>{o.full_name}</p><p className="text-gray-600">{o.email}</p><p className="text-gray-600">{o.phone}</p>
          </div>
          <div className="card space-y-1 p-6 text-sm">
            <h2 className="mb-2 font-semibold">Delivery</h2>
            <p>{o.address}</p><p className="text-gray-600">{o.district}, {o.region}</p>
            {o.instructions && <p className="mt-2 rounded bg-gray-50 p-2 text-gray-600">“{o.instructions}”</p>}
          </div>
          <div className="card space-y-2 p-6 text-sm">
            <h2 className="mb-2 font-semibold">Payment</h2>
            <p>{o.payment_method === "cod" ? "Cash on Delivery" : "Online payment (placeholder, no provider)"}</p>
            <StatusBadge status={o.payment_status} />
          </div>
        </div>
      </div>
    </div>
  );
}
