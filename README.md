# Mini checkout

A small full-stack shop: browse products, manage a cart and place orders.

Next.js 16 (App Router), TypeScript, PostgreSQL 16, Drizzle ORM, Zod, Vitest.

## Run locally

Requirements: Node.js 22.12 or newer, and Docker (or your own PostgreSQL).

```bash
cp .env.example .env
docker compose up -d --wait   # PostgreSQL with the "shop" and "shop_test" databases
npm ci
npm run db:migrate
npm run db:seed
npm run dev                   # http://localhost:3000
```

Without Docker, create two empty databases and put their URLs in `.env`.

For a production build: `npm run build && npm start`.

## Tests

```bash
npm test
npm run typecheck
```

Tests run against a real PostgreSQL database (`TEST_DATABASE_URL`), because row
locks and transactions cannot be tested with a mock. **They empty that database**,
so its name must contain `test`.

They cover totals and cart rules, order persistence, rollback, price validation,
competing buyers, deadlock-prone orders, repeated requests, cancellation races,
status transitions and API input validation.

## Design decisions

**Money is integer cents.** No floating point rounding.

**The server decides prices.** The client sends product ids and quantities. The
server reads prices from the database and calculates the totals. The client also
sends the total it displayed (`expectedTotalCents`). If it differs, the order is
rejected with `PRICE_CHANGED`, so nobody is charged an amount they did not see.

**One transaction per order.** Stock update, order and items are all written, or
none of them.

**No overselling.** Product rows are locked with `SELECT ... FOR UPDATE` before
stock is checked. Rows are locked in id order, which prevents deadlocks between
carts holding the same products. A `CHECK (stock >= 0)` constraint is a backstop.
Pessimistic locking was chosen over optimistic retries because it is simple and
predictable when many people buy the same item.

**No duplicate orders.** `POST /api/orders` requires an `Idempotency-Key`. A
double click or a retry after a lost response returns the original order.

**Order items copy name and price**, so later catalog changes do not alter past
orders.

**The cart lives in the browser** and stores only ids and quantities. It does not
reserve stock. Stock is taken when the order is placed.

**Shipping** is $5.00, free from $100.00.

## Order statuses

```
PENDING ──> PAID ──> SHIPPED
   │          │
   └──────────┴────> CANCELLED   (returns items to stock)
```

Anyone holding an order's link can cancel it while it is `PENDING`. All other
changes need the admin token:

```bash
curl -X PATCH http://localhost:3000/api/orders/ORDER_ID/status \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status":"PAID"}'
```

Set `ADMIN_TOKEN` in your shell to the value from `.env` first.

## API

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/products` | Catalog |
| POST | `/api/orders` | Needs `Idempotency-Key`. 201 new, 200 repeat |
| GET | `/api/orders/:id` | Order with items |
| PATCH | `/api/orders/:id/status` | See above |

Example order body:

```json
{
  "customer": { "name": "Ada", "email": "ada@example.com" },
  "items": [{ "productId": 1, "quantity": 2 }],
  "expectedTotalCents": 17800
}
```

Errors look like `{ "error": { "code", "message", "details" } }`.

## Database changes

Migrations are in `drizzle/`. After editing `src/db/schema.ts`, run
`npm run db:generate`, review the SQL, then `npm run db:migrate`.

## Known limitations

- No user accounts. The unguessable order id is what grants access to an order,
  which includes the customer's name.
- No payment provider. `PAID` is set by an admin.
- Unpaid orders hold stock until cancelled. Production would expire them.
- No rate limiting, so someone could reserve stock with fake orders.
- The catalog has no pagination.
