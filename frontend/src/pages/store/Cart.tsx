import { Minus, Plus, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { ProductImg } from "../../components/ProductCard";
import { EmptyState } from "../../components/ui";
import { useCart } from "../../contexts/CartContext";
import { formatTZS } from "../../lib/format";

export default function Cart() {
  const { lines, update, remove, subtotal, count } = useCart();

  if (!lines.length)
    return (
      <div className="mx-auto max-w-3xl px-4 py-20">
        <EmptyState title="Your cart is empty">
          <Link to="/shop" className="btn-primary mt-4">Continue shopping</Link>
        </EmptyState>
      </div>
    );

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Shopping cart</h1>
      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_340px]">
        <ul className="divide-y divide-gray-200 border-y border-gray-200">
          {lines.map((l) => (
            <li key={l.productId} className="flex gap-4 py-5">
              <Link to={`/products/${l.slug}`} className="shrink-0">
                <ProductImg src={l.image} alt={l.name} className="h-24 w-24 rounded-lg bg-gray-100 object-cover" />
              </Link>
              <div className="flex flex-1 flex-col">
                <div className="flex justify-between gap-4">
                  <Link to={`/products/${l.slug}`} className="font-medium hover:underline">{l.name}</Link>
                  <span className="font-semibold">{formatTZS(l.price * l.quantity)}</span>
                </div>
                <p className="text-sm text-gray-500">{formatTZS(l.price)} each</p>
                <div className="mt-auto flex items-center justify-between pt-3">
                  <div className="flex items-center rounded-lg border border-gray-300">
                    <button className="p-2" onClick={() => update(l.productId, l.quantity - 1)} aria-label="Decrease">
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="w-8 text-center text-sm">{l.quantity}</span>
                    <button className="p-2 disabled:opacity-30" disabled={l.quantity >= l.maxQuantity} onClick={() => update(l.productId, l.quantity + 1)} aria-label="Increase">
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                  <button onClick={() => remove(l.productId)} className="flex items-center gap-1 text-sm text-gray-500 hover:text-red-600">
                    <Trash2 className="h-4 w-4" /> Remove
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <aside className="card h-fit p-6">
          <h2 className="font-semibold">Order summary</h2>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-gray-600">Items ({count})</dt><dd>{formatTZS(subtotal)}</dd></div>
            <div className="flex justify-between"><dt className="text-gray-600">Delivery</dt><dd>Free</dd></div>
            <div className="flex justify-between border-t border-gray-200 pt-3 text-base font-semibold"><dt>Total</dt><dd>{formatTZS(subtotal)}</dd></div>
          </dl>
          <Link to="/checkout" className="btn-primary mt-6 w-full py-3">Proceed to checkout</Link>
          <Link to="/shop" className="mt-3 block text-center text-sm text-gray-600 underline">Continue shopping</Link>
        </aside>
      </div>
    </div>
  );
}
