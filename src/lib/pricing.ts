export const SHIPPING_CENTS = 500;
export const FREE_SHIPPING_FROM_CENTS = 10_000;

export interface PricedLine {
  unitPriceCents: number;
  quantity: number;
}

/** Used by the server to price orders and by the cart to preview them. */
export function calculateTotals(lines: PricedLine[]) {
  const subtotalCents = lines.reduce((sum, l) => sum + l.unitPriceCents * l.quantity, 0);
  const shippingCents = subtotalCents === 0 || subtotalCents >= FREE_SHIPPING_FROM_CENTS ? 0 : SHIPPING_CENTS;
  return { subtotalCents, shippingCents, totalCents: subtotalCents + shippingCents };
}

export function formatMoney(cents: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}
