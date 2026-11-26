import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ProductImg } from "../../components/ProductCard";
import { Spinner } from "../../components/ui";
import { useCart } from "../../contexts/CartContext";
import { formatTZS } from "../../lib/format";
import { api, errorMessage } from "../../services/api";
import type { Order } from "../../types";

const REGIONS = ["Arusha", "Dar es Salaam", "Dodoma", "Geita", "Iringa", "Kagera", "Kilimanjaro", "Mbeya", "Morogoro", "Mwanza", "Pwani", "Tanga", "Zanzibar"];

export default function Checkout() {
  const { lines, subtotal, clear } = useCart();
  const nav = useNavigate();
  const [form, setForm] = useState({
    full_name: "", email: "", phone: "", address: "", region: "Dar es Salaam", district: "", instructions: "", payment_method: "cod",
  });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = useMutation({
    mutationFn: async () =>
      (await api.post<Order>("/checkout/", { ...form, items: lines.map((l) => ({ product_id: l.productId, quantity: l.quantity })) })).data,
    onSuccess: (order) => {
      clear();
      nav(`/order/${order.number}?email=${encodeURIComponent(order.email)}`, { state: { order } });
    },
  });

  if (!lines.length && !submit.isSuccess) return <Navigate to="/cart" replace />;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit.mutate();
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Checkout</h1>
      <form onSubmit={onSubmit} className="mt-8 grid gap-10 lg:grid-cols-[1fr_380px]">
        <div className="space-y-8">
          <section>
            <h2 className="mb-4 font-semibold">Contact information</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="label" htmlFor="full_name">Full name</label>
                <input id="full_name" required className="input" value={form.full_name} onChange={set("full_name")} autoComplete="name" />
              </div>
              <div>
                <label className="label" htmlFor="email">Email</label>
                <input id="email" type="email" required className="input" value={form.email} onChange={set("email")} autoComplete="email" />
              </div>
              <div>
                <label className="label" htmlFor="phone">Phone number</label>
                <input id="phone" type="tel" required placeholder="+255 7xx xxx xxx" pattern="\+?[0-9 ()\-]{7,20}" className="input" value={form.phone} onChange={set("phone")} autoComplete="tel" />
              </div>
            </div>
          </section>
          <section>
            <h2 className="mb-4 font-semibold">Delivery address</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="label" htmlFor="address">Street address</label>
                <input id="address" required className="input" value={form.address} onChange={set("address")} autoComplete="street-address" />
              </div>
              <div>
                <label className="label" htmlFor="region">Region</label>
                <select id="region" className="input" value={form.region} onChange={set("region")}>
                  {REGIONS.map((r) => <option key={r}>{r}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="district">District</label>
                <input id="district" required className="input" value={form.district} onChange={set("district")} />
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="instructions">Delivery instructions (optional)</label>
                <textarea id="instructions" rows={3} className="input" value={form.instructions} onChange={set("instructions")} />
              </div>
            </div>
          </section>
          <section>
            <h2 className="mb-4 font-semibold">Payment method</h2>
            <div className="space-y-3">
              <label className={`card flex cursor-pointer items-start gap-3 p-4 ${form.payment_method === "cod" ? "ring-2 ring-gray-900" : ""}`}>
                <input type="radio" name="pm" value="cod" checked={form.payment_method === "cod"} onChange={set("payment_method")} className="mt-1" />
                <div>
                  <p className="font-medium">Cash on Delivery</p>
                  <p className="text-sm text-gray-500">Pay with cash or mobile money when your order arrives.</p>
                </div>
              </label>
              <label className={`card flex cursor-pointer items-start gap-3 p-4 ${form.payment_method === "online_placeholder" ? "ring-2 ring-gray-900" : ""}`}>
                <input type="radio" name="pm" value="online_placeholder" checked={form.payment_method === "online_placeholder"} onChange={set("payment_method")} className="mt-1" />
                <div>
                  <p className="font-medium">Online payment <span className="badge ml-1 bg-amber-100 text-amber-800">Placeholder</span></p>
                  <p className="text-sm text-gray-500">
                    No payment provider is integrated yet. Your order will be recorded as <strong>awaiting payment</strong> and
                    will not be charged or marked as paid.
                  </p>
                </div>
              </label>
            </div>
          </section>
        </div>

        <aside className="card h-fit p-6">
          <h2 className="font-semibold">Order summary</h2>
          <ul className="mt-4 space-y-3">
            {lines.map((l) => (
              <li key={l.productId} className="flex items-center gap-3 text-sm">
                <div className="relative">
                  <ProductImg src={l.image} alt={l.name} className="h-14 w-14 rounded-md bg-gray-100 object-cover" />
                  <span className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-gray-700 text-[11px] text-white">{l.quantity}</span>
                </div>
                <span className="flex-1">{l.name}</span>
                <span>{formatTZS(l.price * l.quantity)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-6 space-y-2 border-t border-gray-200 pt-4 text-sm">
            <div className="flex justify-between"><dt className="text-gray-600">Subtotal</dt><dd>{formatTZS(subtotal)}</dd></div>
            <div className="flex justify-between"><dt className="text-gray-600">Delivery</dt><dd>Free</dd></div>
            <div className="flex justify-between pt-2 text-base font-semibold"><dt>Total</dt><dd>{formatTZS(subtotal)}</dd></div>
          </dl>
          {submit.isError && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{errorMessage(submit.error)}</p>}
          <button className="btn-primary mt-6 w-full py-3" disabled={submit.isPending}>
            {submit.isPending && <Spinner className="h-4 w-4 text-white" />} Place order
          </button>
          <Link to="/cart" className="mt-3 block text-center text-sm text-gray-600 underline">Back to cart</Link>
        </aside>
      </form>
    </div>
  );
}
