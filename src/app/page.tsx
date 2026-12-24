import { AddToCart } from "@/components/AddToCart";
import { getDb } from "@/db/client";
import { listProducts } from "@/lib/catalog";
import { formatMoney } from "@/lib/pricing";

export const dynamic = "force-dynamic";

export default async function CatalogPage() {
  const products = await listProducts(getDb());
  return (
    <>
      <h1>Products</h1>
      {products.length === 0 && <p>No products yet. Run <code>npm run db:seed</code>.</p>}
      <ul className="grid">
        {products.map((p) => (
          <li key={p.id} className="card">
            <h2>{p.name}</h2>
            <p className="muted grow">{p.description}</p>
            <div className="row">
              <strong>{formatMoney(p.priceCents)}</strong>
              <span className="muted">{p.stock > 0 ? `${p.stock} in stock` : "Out of stock"}</span>
            </div>
            <AddToCart product={p} />
          </li>
        ))}
      </ul>
    </>
  );
}
