import { createHash } from "node:crypto";
import { asc, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { orderItems, orders, products } from "@/db/schema";
import { AppError } from "./errors";
import { calculateTotals } from "./pricing";
import type { CreateOrderInput } from "./validation";

export type OrderStatus = (typeof orders.$inferSelect)["status"];

export const TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING: ["PAID", "CANCELLED"],
  PAID: ["SHIPPED", "CANCELLED"],
  SHIPPED: [],
  CANCELLED: [],
};

function hashRequest({ customer, items }: CreateOrderInput) {
  const sorted = [...items].sort((a, b) => a.productId - b.productId).map((i) => [i.productId, i.quantity]);
  return createHash("sha256").update(JSON.stringify([customer.name, customer.email, sorted])).digest("hex");
}

export async function getOrder(db: Db, id: string) {
  const order = await db.query.orders.findFirst({ where: eq(orders.id, id) });
  if (!order) return null;
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, id)).orderBy(asc(orderItems.id));
  const { idempotencyKey: _key, requestHash: _hash, ...publicFields } = order;
  return { ...publicFields, items };
}

/**
 * Creates an order and takes its stock in one transaction: either everything
 * is written or nothing is.
 */
export async function createOrder(db: Db, input: CreateOrderInput, idempotencyKey: string) {
  const requestHash = hashRequest(input);

  const result = await db.transaction(async (tx) => {
    // Serialises requests that share a key, so a double click cannot create two orders.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${idempotencyKey.toLowerCase()}, 0))`);

    const existing = await tx.query.orders.findFirst({ where: eq(orders.idempotencyKey, idempotencyKey) });
    if (existing) {
      if (existing.requestHash !== requestHash) {
        throw new AppError(422, "IDEMPOTENCY_KEY_REUSED", "This key was already used for a different order.");
      }
      return { id: existing.id, created: false };
    }

    // Row locks make concurrent buyers of a product wait for each other. Locking
    // in id order stops two multi-product orders from deadlocking.
    const ids = input.items.map((i) => i.productId);
    const locked = await tx
      .select()
      .from(products)
      .where(inArray(products.id, ids))
      .orderBy(asc(products.id))
      .for("update");
    const byId = new Map(locked.map((p) => [p.id, p]));

    const lines = input.items.map(({ productId, quantity }) => {
      const product = byId.get(productId);
      if (!product) throw new AppError(422, "UNKNOWN_PRODUCT", "A product in your cart no longer exists.", { productId });
      return { product, quantity };
    });

    const shortages = lines
      .filter((l) => l.quantity > l.product.stock)
      .map((l) => ({ productId: l.product.id, name: l.product.name, requested: l.quantity, available: l.product.stock }));
    if (shortages.length > 0) {
      const summary = shortages.map((s) => `${s.name} (${s.available} left)`).join(", ");
      throw new AppError(409, "INSUFFICIENT_STOCK", `Not enough stock: ${summary}.`, shortages);
    }

    const totals = calculateTotals(lines.map((l) => ({ unitPriceCents: l.product.priceCents, quantity: l.quantity })));
    if (totals.totalCents !== input.expectedTotalCents) {
      throw new AppError(409, "PRICE_CHANGED", "Prices have changed. Check the new total and try again.", totals);
    }

    for (const { product, quantity } of lines) {
      await tx
        .update(products)
        .set({ stock: sql`${products.stock} - ${quantity}` })
        .where(eq(products.id, product.id));
    }

    const [order] = await tx
      .insert(orders)
      .values({
        idempotencyKey,
        requestHash,
        customerName: input.customer.name,
        customerEmail: input.customer.email,
        ...totals,
      })
      .returning({ id: orders.id });

    await tx.insert(orderItems).values(
      lines.map(({ product, quantity }) => ({
        orderId: order!.id,
        productId: product.id,
        productName: product.name,
        unitPriceCents: product.priceCents,
        quantity,
      })),
    );

    return { id: order!.id, created: true };
  });

  return { order: (await getOrder(db, result.id))!, created: result.created };
}

/** Moves an order to a new status. Cancelling returns its items to stock. */
export async function updateOrderStatus(db: Db, id: string, next: OrderStatus, { isAdmin }: { isAdmin: boolean }) {
  await db.transaction(async (tx) => {
    // Locking the order stops two concurrent cancellations from restocking twice.
    const [order] = await tx.select().from(orders).where(eq(orders.id, id)).for("update");
    if (!order) throw new AppError(404, "NOT_FOUND", "Order not found.");

    // A customer may only cancel an order that has not been paid.
    if (!isAdmin && !(order.status === "PENDING" && next === "CANCELLED")) {
      throw new AppError(403, "FORBIDDEN", "You are not allowed to make this change.");
    }
    if (!TRANSITIONS[order.status].includes(next)) {
      throw new AppError(409, "INVALID_TRANSITION", `An order cannot go from ${order.status} to ${next}.`);
    }

    if (next === "CANCELLED") {
      const items = await tx
        .select()
        .from(orderItems)
        .where(eq(orderItems.orderId, id))
        .orderBy(asc(orderItems.productId));
      for (const item of items) {
        await tx
          .update(products)
          .set({ stock: sql`${products.stock} + ${item.quantity}` })
          .where(eq(products.id, item.productId));
      }
    }

    await tx.update(orders).set({ status: next, updatedAt: new Date() }).where(eq(orders.id, id));
  });

  return (await getOrder(db, id))!;
}
