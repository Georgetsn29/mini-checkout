import { getDb } from "@/db/client";
import { AppError } from "@/lib/errors";
import { errorResponse, readJson } from "@/lib/http";
import { createOrder } from "@/lib/orders";
import { createOrderSchema, uuidSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const key = uuidSchema.safeParse(request.headers.get("idempotency-key"));
    if (!key.success) {
      throw new AppError(400, "IDEMPOTENCY_KEY_REQUIRED", "Send an Idempotency-Key header containing a UUID.");
    }
    const input = createOrderSchema.parse(await readJson(request));
    const { order, created } = await createOrder(getDb(), input, key.data);
    return Response.json({ order }, { status: created ? 201 : 200 });
  } catch (error) {
    return errorResponse(error);
  }
}
