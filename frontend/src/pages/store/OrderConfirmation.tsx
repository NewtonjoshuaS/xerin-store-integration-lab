import { useQuery } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { EmptyState, PageLoader, StatusBadge } from "../../components/ui";
import { formatDate, formatTZS } from "../../lib/format";
import { api } from "../../services/api";
import type { Order } from "../../types";

export default function OrderConfirmation() {
  const { number } = useParams();
  const [params] = useSearchParams();
  const state = useLocation().state as { order?: Order } | null;
  const { data: order, isLoading } = useQuery({
    queryKey: ["order", number],
    queryFn: async () => (await api.get<Order>(`/orders/${number}/`, { params: { email: params.get("email") } })).data,
    initialData: state?.order,
  });

  if (isLoading) return <PageLoader />;
  if (!order)
    return (
      <div className="mx-auto max-w-3xl px-4 py-20">
        <EmptyState title="Order not found" />
      </div>
    );

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <div className="text-center">
        <CheckCircle2 className="mx-auto h-14 w-14 text-green-600" />
        <h1 className="mt-4 text-3xl font-semibold tracking-tight">Thank you, {order.full_name.split(" ")[0]}!</h1>
        <p className="mt-2 text-gray-600">Your order has been received. A confirmation is shown below.</p>
      </div>

      <div className="card mt-10 divide-y divide-gray-100">
        <div className="grid gap-4 p-6 text-sm sm:grid-cols-3">
          <div><p className="text-gray-500">Order number</p><p className="font-semibold">{order.number}</p></div>
          <div><p className="text-gray-500">Date</p><p>{formatDate(order.created_at)}</p></div>
          <div><p className="text-gray-500">Status</p><StatusBadge status={order.status} /></div>
        </div>
        <ul className="p-6">
          {order.items.map((i) => (
            <li key={i.id} className="flex justify-between py-2 text-sm">
              <span>{i.product_name} × {i.quantity}</span>
              <span>{formatTZS(i.line_total)}</span>
            </li>
          ))}
          <li className="mt-3 flex justify-between border-t border-gray-200 pt-3 font-semibold">
            <span>Total</span>
            <span>{formatTZS(order.total)}</span>
          </li>
        </ul>
        <div className="grid gap-6 p-6 text-sm sm:grid-cols-2">
          <div>
            <p className="font-medium">Customer</p>
            <p className="mt-1 text-gray-600">{order.full_name}<br />{order.email}<br />{order.phone}</p>
          </div>
          <div>
            <p className="font-medium">Delivery</p>
            <p className="mt-1 text-gray-600">{order.address}<br />{order.district}, {order.region}</p>
          </div>
          <div className="sm:col-span-2">
            <p className="font-medium">Payment</p>
            <p className="mt-1 text-gray-600">
              {order.payment_method === "cod"
                ? "Cash on Delivery — pay when your order arrives."
                : "Online payment placeholder — no payment has been taken. Status: awaiting payment provider."}
            </p>
          </div>
        </div>
      </div>
      <div className="mt-8 text-center">
        <Link to="/shop" className="btn-primary">Continue shopping</Link>
      </div>
    </div>
  );
}
