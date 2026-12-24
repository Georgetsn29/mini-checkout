"use client";

import { addItem } from "@/lib/cart";
import type { Product } from "@/lib/catalog";
import { useCart } from "./CartProvider";

export function AddToCart({ product }: { product: Product }) {
  const { items, ready, update } = useCart();
  const inCart = items.find((i) => i.productId === product.id)?.quantity ?? 0;
  const soldOut = product.stock === 0;

  return (
    <button
      disabled={!ready || soldOut || inCart >= product.stock}
      onClick={() => update((cart) => addItem(cart, product.id, product.stock))}
      aria-label={`Add ${product.name} to cart`}
    >
      {soldOut ? "Sold out" : inCart >= product.stock ? "All in cart" : inCart > 0 ? `Add another (${inCart})` : "Add to cart"}
    </button>
  );
}
