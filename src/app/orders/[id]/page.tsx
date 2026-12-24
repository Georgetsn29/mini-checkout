import Link from "next/link";
import { notFound } from "next/navigation";
import { CancelOrder } from "@/components/CancelOrder";
import { getDb } from "@/db/client";
import { getOrder } from "@/lib/orders";
import { formatMoney } from "@/lib/pricing";
import { uuidSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const id = uuidSchema.safeParse((await params).id);
  const order = id.success ? await getOrder(getDb(), id.data) : null;
  if (!order) notFound();

  return (
    <>
      <h1>Order received</h1>
      <p>
        Thank you, {order.customerName}. Status: <strong data-testid="status">{order.status}</strong>
      </p>
      <p className="muted">Order {order.id}</p>
      <ul className="lines">
        {order.items.map((item) => (
          <li key={item.id}>
            <span className="grow">{item.productName} × {item.quantity}</span>
            <span className="amount">{formatMoney(item.unitPriceCents * item.quantity)}</span>
          </li>
        ))}
      </ul>
      <dl className="totals">
        <dt>Subtotal</dt>
        <dd>{formatMoney(order.subtotalCents)}</dd>
        <dt>Shipping</dt>
        <dd>{order.shippingCents === 0 ? "Free" : formatMoney(order.shippingCents)}</dd>
        <dt>Total</dt>
        <dd>{formatMoney(order.totalCents)}</dd>
      </dl>
      {order.status === "PENDING" && <CancelOrder orderId={order.id} />}
      <p><Link href="/">Continue shopping</Link></p>
    </>
  );
}
