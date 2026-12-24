"use client";

import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from "react";
import { parseCart, type CartItem } from "@/lib/cart";

const KEY = "cart";
const listeners = new Set<() => void>();
// Fallback for browsers that refuse storage.
let memory: string | null = null;

function read() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return memory;
  }
}

function write(value: string) {
  memory = value;
  try {
    localStorage.setItem(KEY, value);
  } catch {}
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener); // changes from other tabs
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

interface CartContext {
  items: CartItem[];
  ready: boolean;
  update: (change: (items: CartItem[]) => CartItem[]) => void;
}

const Context = createContext<CartContext | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  // undefined means "server render": the cart is not known yet.
  const raw = useSyncExternalStore<string | null | undefined>(subscribe, read, () => undefined);
  const items = useMemo(() => parseCart(raw ?? null), [raw]);
  const update = useCallback<CartContext["update"]>((change) => {
    write(JSON.stringify(change(parseCart(read()))));
  }, []);

  return <Context.Provider value={{ items, ready: raw !== undefined, update }}>{children}</Context.Provider>;
}

export function useCart() {
  const cart = useContext(Context);
  if (!cart) throw new Error("useCart must be used inside CartProvider");
  return cart;
}
