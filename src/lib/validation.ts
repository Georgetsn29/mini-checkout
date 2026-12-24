import { z } from "zod";
import { MAX_QUANTITY } from "./cart";

export const uuidSchema = z.uuid();

export const createOrderSchema = z.object({
  customer: z.object({
    name: z.string().trim().min(1, "Name is required").max(100),
    email: z.string().trim().max(254).pipe(z.email("Enter a valid email")),
  }),
  items: z
    .array(
      z.object({
        productId: z.int().positive().max(2_147_483_647),
        quantity: z.int().min(1).max(MAX_QUANTITY),
      }),
    )
    .min(1, "Your cart is empty")
    .max(50)
    .refine((items) => new Set(items.map((i) => i.productId)).size === items.length, "Duplicate products"),
  // What the customer saw. It is only compared with the server's total, never charged.
  expectedTotalCents: z.int().nonnegative(),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const statusSchema = z.object({ status: z.enum(["PAID", "SHIPPED", "CANCELLED"]) });
