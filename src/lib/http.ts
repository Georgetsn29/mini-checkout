import { createHash, timingSafeEqual } from "node:crypto";
import { z, ZodError } from "zod";
import { AppError } from "./errors";

export async function readJson(request: Request): Promise<unknown> {
  // Requiring JSON also stops other websites from posting here with a plain form.
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    throw new AppError(415, "UNSUPPORTED_MEDIA_TYPE", "Send application/json.");
  }
  try {
    return await request.json();
  } catch {
    throw new AppError(400, "INVALID_JSON", "The request body is not valid JSON.");
  }
}

export function isAdmin(request: Request) {
  const token = process.env.ADMIN_TOKEN;
  if (!token) return false;
  const hash = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(hash(request.headers.get("authorization") ?? ""), hash(`Bearer ${token}`));
}

export function errorResponse(error: unknown) {
  if (error instanceof AppError) {
    const { status, code, message, details } = error;
    return Response.json({ error: { code, message, details } }, { status });
  }
  if (error instanceof ZodError) {
    const message = error.issues[0]?.message ?? "Invalid request";
    return Response.json(
      { error: { code: "VALIDATION_ERROR", message, details: z.flattenError(error) } },
      { status: 400 },
    );
  }
  console.error(error);
  return Response.json({ error: { code: "INTERNAL_ERROR", message: "Something went wrong." } }, { status: 500 });
}
