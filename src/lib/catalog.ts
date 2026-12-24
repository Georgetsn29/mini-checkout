import { asc } from "drizzle-orm";
import type { Db } from "@/db/client";
import { products } from "@/db/schema";

export type Product = typeof products.$inferSelect;

export function listProducts(db: Db): Promise<Product[]> {
  return db.select().from(products).orderBy(asc(products.id));
}
