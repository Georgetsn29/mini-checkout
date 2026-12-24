import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PATCH } from "@/app/api/orders/[id]/status/route";
import { POST } from "@/app/api/orders/route";
import { createDb } from "@/db/client";
import { orderItems, orders, products } from "@/db/schema";
import { createOrder, updateOrderStatus } from "@/lib/orders";
import { calculateTotals } from "@/lib/pricing";

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.includes("test")) {
  throw new Error('TEST_DATABASE_URL must point to a database with "test" in its name (tests empty it).');
}
process.env.DATABASE_URL = url; // the route handlers must use the test database too
process.env.ADMIN_TOKEN = "test-token";

const { db, pool } = createDb(url);
let keyboard: typeof products.$inferSelect;
let lamp: typeof products.$inferSelect;

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "drizzle" });
});
beforeEach(async () => {
  await db.execute(sql`truncate order_items, orders, products restart identity cascade`);
  [keyboard, lamp] = (await db
    .insert(products)
    .values([
      { slug: "keyboard", name: "Keyboard", description: "", priceCents: 8000, stock: 10 },
      { slug: "lamp", name: "Lamp", description: "", priceCents: 2000, stock: 3 },
    ])
    .returning()) as [typeof keyboard, typeof lamp];
});
afterAll(async () => {
  await pool.end();
});

function order(...lines: [typeof keyboard, number][]) {
  return {
    customer: { name: "Ada", email: "ada@example.com" },
    items: lines.map(([p, quantity]) => ({ productId: p.id, quantity })),
    expectedTotalCents: calculateTotals(lines.map(([p, quantity]) => ({ unitPriceCents: p.priceCents, quantity }))).totalCents,
  };
}
const place = (...lines: [typeof keyboard, number][]) => createOrder(db, order(...lines), randomUUID());
const stockOf = async (id: number) => (await db.query.products.findFirst({ where: eq(products.id, id) }))!.stock;
const countOrders = async () => (await db.select().from(orders)).length;

describe("createOrder", () => {
  it("persists the order and its items and reduces stock", async () => {
    const { order: created } = await place([keyboard, 1], [lamp, 2]);
    expect(created).toMatchObject({ status: "PENDING", subtotalCents: 12000, shippingCents: 0, totalCents: 12000 });
    expect(await db.select().from(orderItems)).toHaveLength(2);
    expect(await stockOf(keyboard.id)).toBe(9);
    expect(await stockOf(lamp.id)).toBe(1);
  });

  it("writes nothing when any line is short of stock", async () => {
    await expect(place([keyboard, 1], [lamp, 4])).rejects.toMatchObject({ code: "INSUFFICIENT_STOCK" });
    expect(await countOrders()).toBe(0);
    expect(await stockOf(keyboard.id)).toBe(10);
  });

  it("rejects an order when the price changed after the customer saw it", async () => {
    const stale = order([lamp, 1]);
    await db.update(products).set({ priceCents: 2500 }).where(eq(products.id, lamp.id));
    await expect(createOrder(db, stale, randomUUID())).rejects.toMatchObject({ code: "PRICE_CHANGED" });
    expect(await stockOf(lamp.id)).toBe(3);
  });

  it("never oversells when buyers compete", async () => {
    const results = await Promise.allSettled(Array.from({ length: 12 }, () => place([lamp, 1])));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    for (const r of results) {
      if (r.status === "rejected") expect(r.reason).toMatchObject({ code: "INSUFFICIENT_STOCK" });
    }
    expect(await stockOf(lamp.id)).toBe(0);
    expect(await countOrders()).toBe(3);
  });

  it("does not deadlock when carts list products in opposite order", async () => {
    await db.update(products).set({ stock: 100 });
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        i % 2 ? place([keyboard, 1], [lamp, 1]) : place([lamp, 1], [keyboard, 1]),
      ),
    );
    expect(await stockOf(keyboard.id)).toBe(80);
    expect(await stockOf(lamp.id)).toBe(80);
  });

  it("creates one order for simultaneous requests with the same key", async () => {
    const key = randomUUID();
    const results = await Promise.all(Array.from({ length: 5 }, () => createOrder(db, order([lamp, 1]), key)));
    expect(new Set(results.map((r) => r.order.id)).size).toBe(1);
    expect(results.filter((r) => r.created)).toHaveLength(1);
    expect(await stockOf(lamp.id)).toBe(2);
  });

  it("refuses to reuse a key for a different order", async () => {
    const key = randomUUID();
    await createOrder(db, order([lamp, 1]), key);
    await expect(createOrder(db, order([lamp, 2]), key)).rejects.toMatchObject({ code: "IDEMPOTENCY_KEY_REUSED" });
  });
});

describe("order statuses", () => {
  it("restocks exactly once when cancellations race", async () => {
    const { order: created } = await place([lamp, 2]);
    const results = await Promise.allSettled(
      Array.from({ length: 4 }, () => updateOrderStatus(db, created.id, "CANCELLED", { isAdmin: true })),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await stockOf(lamp.id)).toBe(3);
  });

  it("follows the allowed transitions", async () => {
    const { order: created } = await place([lamp, 1]);
    const admin = { isAdmin: true };
    await expect(updateOrderStatus(db, created.id, "SHIPPED", admin)).rejects.toMatchObject({ code: "INVALID_TRANSITION" });
    await updateOrderStatus(db, created.id, "PAID", admin);
    await updateOrderStatus(db, created.id, "SHIPPED", admin);
    await expect(updateOrderStatus(db, created.id, "CANCELLED", admin)).rejects.toMatchObject({ code: "INVALID_TRANSITION" });
  });
});

describe("HTTP API", () => {
  const post = (body: unknown, headers: Record<string, string> = {}) =>
    POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": randomUUID(), ...headers },
        body: typeof body === "string" ? body : JSON.stringify(body),
      }),
    );
  const patch = (id: string, status: string, headers: Record<string, string> = {}) =>
    PATCH(
      new Request(`http://localhost/api/orders/${id}/status`, {
        method: "PATCH",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify({ status }),
      }),
      { params: Promise.resolve({ id }) },
    );

  it("ignores prices sent by the client", async () => {
    const body = order([lamp, 1]);
    const response = await post({ ...body, totalCents: 1, items: [{ ...body.items[0], unitPriceCents: 1 }] });
    expect(response.status).toBe(201);
    const { order: created } = await response.json();
    expect(created.totalCents).toBe(2500);
    expect(created.items[0].unitPriceCents).toBe(2000);
    expect(created).not.toHaveProperty("idempotencyKey");
  });

  it.each([
    ["an empty cart", { items: [] }],
    ["a zero quantity", { items: [{ productId: 1, quantity: 0 }] }],
    ["a fractional quantity", { items: [{ productId: 1, quantity: 1.5 }] }],
    ["duplicate lines", { items: [{ productId: 1, quantity: 1 }, { productId: 1, quantity: 1 }] }],
    ["a bad email", { customer: { name: "Ada", email: "nope" } }],
  ])("rejects %s", async (_label, override) => {
    const response = await post({ ...order([lamp, 1]), ...override });
    expect(response.status).toBe(400);
    expect(await countOrders()).toBe(0);
  });

  it("rejects bad JSON, a wrong content type and a missing key", async () => {
    expect((await post("{")).status).toBe(400);
    expect((await post(order([lamp, 1]), { "content-type": "text/plain" })).status).toBe(415);
    expect((await post(order([lamp, 1]), { "idempotency-key": "" })).status).toBe(400);
  });

  it("lets a customer cancel but not mark an order paid", async () => {
    const { order: created } = await place([lamp, 1]);
    expect((await patch(created.id, "PAID")).status).toBe(403);
    expect((await patch(created.id, "PAID", { authorization: "Bearer wrong" })).status).toBe(403);
    expect((await patch(created.id, "CANCELLED")).status).toBe(200);

    const { order: second } = await place([lamp, 1]);
    expect((await patch(second.id, "PAID", { authorization: "Bearer test-token" })).status).toBe(200);
    expect((await patch(second.id, "CANCELLED")).status).toBe(403);
  });
});
