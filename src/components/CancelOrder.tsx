"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function CancelOrder({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function cancel() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "CANCELLED" }),
      });
      if (!response.ok) setError((await response.json()).error.message);
      router.refresh();
    } catch {
      setError("We could not reach the shop. Try again.");
    }
    setBusy(false);
  }

  return (
    <>
      <button className="secondary" onClick={cancel} disabled={busy}>Cancel order</button>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
