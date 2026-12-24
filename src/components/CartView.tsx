"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { removeItem, setQuantity } from "@/lib/cart";
import type { Product } from "@/lib/catalog";
import { calculateTotals, formatMoney } from "@/lib/pricing";
import { useCart } from "./CartProvider";

const ATTEMPT_KEY = "checkout-attempt";

/** Keeps the same idempotency key while the order is unchanged, even across a reload. */
function idempotencyKeyFor(signature: string) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(ATTEMPT_KEY) ?? "null");
    if (saved?.signature === signature) return saved.key as string;
  } catch {}
  const key = crypto.randomUUID();
  try {
    sessionStorage.setItem(ATTEMPT_KEY, JSON.stringify({ signature, key }));
  } catch {}
  return key;
}

export function CartView({ products }: { products: Product[] }) {
  const { items, ready, update } = useCart();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!ready) return <p>Loading cart…</p>;
  if (items.length === 0) {
    return (
      <p>
        Your cart is empty. <Link href="/">Browse products</Link>
      </p>
    );
  }

  const lines = items.map((item) => ({ ...item, product: products.find((p) => p.id === item.productId) }));
  const totals = calculateTotals(
    lines.map((l) => ({ unitPriceCents: l.product?.priceCents ?? 0, quantity: l.quantity })),
  );
  const blocked = lines.some((l) => !l.product || l.quantity > l.product.stock);

  async function checkout(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    const form = new FormData(event.currentTarget);
    const customer = { name: String(form.get("name")), email: String(form.get("email")) };
    const body = JSON.stringify({ customer, items, expectedTotalCents: totals.totalCents });

    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKeyFor(body) },
        body,
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error.message);
        router.refresh(); // fetch current prices and stock
        setSubmitting(false);
        return;
      }
      try {
        sessionStorage.removeItem(ATTEMPT_KEY);
      } catch {}
      update(() => []);
      router.push(`/orders/${data.order.id}`);
    } catch {
      setError("We could not reach the shop. It is safe to try again.");
      setSubmitting(false);
    }
  }

  return (
    <>
      <ul className="lines">
        {lines.map(({ productId, quantity, product }) => (
          <li key={productId}>
            <div className="grow">
              <strong>{product?.name ?? "Unavailable product"}</strong>
              {product && <div className="muted">{formatMoney(product.priceCents)} each</div>}
              {product && quantity > product.stock && (
                <div className="error">Only {product.stock} left. Lower the quantity or remove the item.</div>
              )}
            </div>
            {product && (
              <div className="stepper">
                <button
                  className="secondary"
                  aria-label={`Decrease ${product.name}`}
                  disabled={quantity <= 1 || product.stock === 0}
                  onClick={() => update((c) => setQuantity(c, productId, quantity - 1, product.stock))}
                >
                  −
                </button>
                <span aria-live="polite">{quantity}</span>
                <button
                  className="secondary"
                  aria-label={`Increase ${product.name}`}
                  disabled={quantity >= product.stock}
                  onClick={() => update((c) => setQuantity(c, productId, quantity + 1, product.stock))}
                >
                  +
                </button>
              </div>
            )}
            <span className="amount">{formatMoney((product?.priceCents ?? 0) * quantity)}</span>
            <button className="link" onClick={() => update((c) => removeItem(c, productId))}>
              Remove
            </button>
          </li>
        ))}
      </ul>

      <dl className="totals">
        <dt>Subtotal</dt>
        <dd>{formatMoney(totals.subtotalCents)}</dd>
        <dt>Shipping</dt>
        <dd>{totals.shippingCents === 0 ? "Free" : formatMoney(totals.shippingCents)}</dd>
        <dt>Total</dt>
        <dd>{formatMoney(totals.totalCents)}</dd>
      </dl>

      <form onSubmit={checkout}>
        <label>
          Name
          <input name="name" required maxLength={100} autoComplete="name" />
        </label>
        <label>
          Email
          <input name="email" type="email" required maxLength={254} autoComplete="email" />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button disabled={submitting || blocked}>{submitting ? "Placing order…" : "Place order"}</button>
      </form>
    </>
  );
}
