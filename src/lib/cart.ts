export const MAX_QUANTITY = 99;

/** The cart holds ids and quantities only. Prices always come from the server. */
export interface CartItem {
  productId: number;
  quantity: number;
}

function clamp(quantity: number, available: number) {
  return Math.max(0, Math.min(Math.trunc(quantity) || 0, available, MAX_QUANTITY));
}

export function setQuantity(cart: CartItem[], productId: number, quantity: number, available: number): CartItem[] {
  const next = clamp(quantity, available);
  if (next === 0) return removeItem(cart, productId);
  return cart.some((i) => i.productId === productId)
    ? cart.map((i) => (i.productId === productId ? { productId, quantity: next } : i))
    : [...cart, { productId, quantity: next }];
}

export function addItem(cart: CartItem[], productId: number, available: number): CartItem[] {
  const current = cart.find((i) => i.productId === productId)?.quantity ?? 0;
  return setQuantity(cart, productId, current + 1, available);
}

export function removeItem(cart: CartItem[], productId: number): CartItem[] {
  return cart.filter((i) => i.productId !== productId);
}

/** localStorage can hold anything, so validate it before use. */
export function parseCart(raw: string | null): CartItem[] {
  try {
    const value: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(value)) return [];
    const seen = new Set<number>();
    return value.filter((i): i is CartItem => {
      const ok =
        Number.isInteger(i?.productId) &&
        Number.isInteger(i?.quantity) &&
        i.quantity > 0 &&
        i.quantity <= MAX_QUANTITY &&
        !seen.has(i.productId);
      if (ok) seen.add(i.productId);
      return ok;
    });
  } catch {
    return [];
  }
}
