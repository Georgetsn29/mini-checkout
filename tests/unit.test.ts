import { describe, expect, it } from "vitest";
import { addItem, parseCart, removeItem, setQuantity } from "@/lib/cart";
import { calculateTotals } from "@/lib/pricing";

describe("calculateTotals", () => {
  it("adds flat shipping below the free threshold", () => {
    expect(calculateTotals([{ unitPriceCents: 1999, quantity: 3 }])).toEqual({
      subtotalCents: 5997, shippingCents: 500, totalCents: 6497,
    });
  });
  it("ships free from the threshold", () => {
    expect(calculateTotals([{ unitPriceCents: 5000, quantity: 2 }]).shippingCents).toBe(0);
  });
  it("charges nothing for an empty cart", () => {
    expect(calculateTotals([]).totalCents).toBe(0);
  });
});

describe("cart", () => {
  it("adds, increments and removes items", () => {
    const cart = addItem(addItem([], 1, 10), 1, 10);
    expect(cart).toEqual([{ productId: 1, quantity: 2 }]);
    expect(removeItem(cart, 1)).toEqual([]);
  });
  it("never exceeds the available stock", () => {
    expect(setQuantity([], 1, 50, 3)).toEqual([{ productId: 1, quantity: 3 }]);
    expect(addItem([], 1, 0)).toEqual([]);
  });
  it("removes an item set to zero", () => {
    expect(setQuantity([{ productId: 1, quantity: 2 }], 1, 0, 5)).toEqual([]);
  });
  it("discards corrupt stored data", () => {
    expect(parseCart("not json")).toEqual([]);
    expect(parseCart('[{"productId":1,"quantity":-2},{"productId":2,"quantity":1},null]')).toEqual([
      { productId: 2, quantity: 1 },
    ]);
  });
});
