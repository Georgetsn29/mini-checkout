import { getDb } from "@/db/client";
import { AppError } from "@/lib/errors";
import { errorResponse, isAdmin, readJson } from "@/lib/http";
import { updateOrderStatus } from "@/lib/orders";
import { statusSchema, uuidSchema } from "@/lib/validation";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const id = uuidSchema.safeParse((await params).id);
    if (!id.success) throw new AppError(404, "NOT_FOUND", "Order not found.");
    const { status } = statusSchema.parse(await readJson(request));
    const order = await updateOrderStatus(getDb(), id.data, status, { isAdmin: isAdmin(request) });
    return Response.json({ order });
  } catch (error) {
    return errorResponse(error);
  }
}
