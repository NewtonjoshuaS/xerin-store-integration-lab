import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { addLine, itemCount, setQuantity, subtotal } from "../lib/cart";
import type { CartLine, Product } from "../types";

const STORAGE_KEY = "xl_cart_v1";

interface CartCtx {
  lines: CartLine[];
  count: number;
  subtotal: number;
  add: (p: Product, qty?: number) => void;
  update: (productId: number, qty: number) => void;
  remove: (productId: number) => void;
  clear: () => void;
}

const Ctx = createContext<CartCtx | null>(null);

function load(): CartLine[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>(load);

  // Persist between browser sessions.
  useEffect(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(lines)), [lines]);

  const value = useMemo<CartCtx>(
    () => ({
      lines,
      count: itemCount(lines),
      subtotal: subtotal(lines),
      add: (p, qty = 1) =>
        setLines((ls) =>
          addLine(ls, {
            productId: p.id,
            slug: p.slug,
            name: p.name,
            price: parseFloat(p.price),
            image: p.images[0]?.url || "",
            quantity: qty,
            maxQuantity: p.quantity,
          }),
        ),
      update: (id, qty) => setLines((ls) => setQuantity(ls, id, qty)),
      remove: (id) => setLines((ls) => setQuantity(ls, id, 0)),
      clear: () => setLines([]),
    }),
    [lines],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCart outside CartProvider");
  return c;
}
