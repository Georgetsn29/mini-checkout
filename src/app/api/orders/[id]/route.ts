import { getDb } from "@/db/client";
import { AppError } from "@/lib/errors";
import { errorResponse } from "@/lib/http";
import { getOrder } from "@/lib/orders";
import { uuidSchema } from "@/lib/validation";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const id = uuidSchema.safeParse((await params).id);
    const order = id.success ? await getOrder(getDb(), id.data) : null;
    if (!order) throw new AppError(404, "NOT_FOUND", "Order not found.");
    return Response.json({ order });
  } catch (error) {
    return errorResponse(error);
  }
}
