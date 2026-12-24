"use client";

import Link from "next/link";
import { useCart } from "./CartProvider";

export function Header() {
  const count = useCart().items.reduce((sum, i) => sum + i.quantity, 0);
  return (
    <header>
      <Link href="/" className="brand">Mini Shop</Link>
      <Link href="/cart">Cart ({count})</Link>
    </header>
  );
}
