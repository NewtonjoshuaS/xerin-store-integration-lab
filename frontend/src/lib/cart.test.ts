import { describe, expect, it } from "vitest";
import type { CartLine } from "../types";
import { addLine, itemCount, setQuantity, subtotal } from "./cart";

const line = (over: Partial<CartLine> = {}): CartLine => ({
  productId: 1, slug: "a", name: "A", price: 1000, image: "", quantity: 1, maxQuantity: 3, ...over,
});

describe("cart", () => {
  it("adds and merges lines without exceeding stock", () => {
    let c = addLine([], line());
    c = addLine(c, line({ quantity: 5 }));
    expect(c).toHaveLength(1);
    expect(c[0].quantity).toBe(3);
  });

  it("updates and removes quantities", () => {
    let c = addLine([], line());
    c = setQuantity(c, 1, 2);
    expect(c[0].quantity).toBe(2);
    expect(setQuantity(c, 1, 0)).toHaveLength(0);
  });

  it("computes subtotal and count", () => {
    const c = [line({ quantity: 2 }), line({ productId: 2, price: 500, quantity: 3 })];
    expect(subtotal(c)).toBe(3500);
    expect(itemCount(c)).toBe(5);
  });
});
