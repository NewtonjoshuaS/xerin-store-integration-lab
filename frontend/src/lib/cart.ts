import type { CartLine } from "../types";

/** Pure cart reducer helpers (unit-tested in cart.test.ts). */
export function addLine(lines: CartLine[], line: CartLine): CartLine[] {
  const existing = lines.find((l) => l.productId === line.productId);
  if (existing) {
    return lines.map((l) =>
      l.productId === line.productId
        ? { ...l, maxQuantity: line.maxQuantity, quantity: Math.min(l.quantity + line.quantity, line.maxQuantity) }
        : l,
    );
  }
  return [...lines, { ...line, quantity: Math.min(line.quantity, line.maxQuantity) }];
}

export function setQuantity(lines: CartLine[], productId: number, qty: number): CartLine[] {
  if (qty <= 0) return lines.filter((l) => l.productId !== productId);
  return lines.map((l) => (l.productId === productId ? { ...l, quantity: Math.min(qty, l.maxQuantity) } : l));
}

export function subtotal(lines: CartLine[]): number {
  return lines.reduce((sum, l) => sum + l.price * l.quantity, 0);
}

export function itemCount(lines: CartLine[]): number {
  return lines.reduce((n, l) => n + l.quantity, 0);
}
