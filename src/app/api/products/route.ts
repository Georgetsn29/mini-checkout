import { getDb } from "@/db/client";
import { listProducts } from "@/lib/catalog";
import { errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json({ products: await listProducts(getDb()) });
  } catch (error) {
    return errorResponse(error);
  }
}
