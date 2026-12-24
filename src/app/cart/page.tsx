import { CartView } from "@/components/CartView";
import { getDb } from "@/db/client";
import { listProducts } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export default async function CartPage() {
  return (
    <>
      <h1>Your cart</h1>
      <CartView products={await listProducts(getDb())} />
    </>
  );
}
