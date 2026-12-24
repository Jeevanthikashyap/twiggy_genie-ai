import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserFromRequest } from "@/lib/auth";
import { addToCart, clearCart, updateCartItem, viewCart } from "@/lib/commerce";
import { handleCommerceError, jsonError } from "@/lib/http";

export async function GET(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) return jsonError("Unauthorized", 401);
  return NextResponse.json(await viewCart(user));
}

const AddSchema = z.object({
  dish_id: z.string().min(1),
  quantity: z.number().int().positive().max(20).optional(),
  notes: z.string().optional(),
  replace_cart: z.boolean().optional(),
});

export async function POST(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) return jsonError("Unauthorized", 401);

  try {
    const body = await req.json();
    const parsed = AddSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid cart item", 400);
    }
    return NextResponse.json(await addToCart(user, parsed.data));
  } catch (err) {
    return handleCommerceError(err);
  }
}

const PatchSchema = z.object({
  dish_id: z.string().min(1),
  quantity: z.number().int().min(0).max(20),
});

export async function PATCH(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) return jsonError("Unauthorized", 401);

  try {
    const body = await req.json();
    const parsed = PatchSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid update payload", 400);
    }
    return NextResponse.json(await updateCartItem(user, parsed.data.dish_id, parsed.data.quantity));
  } catch (err) {
    return handleCommerceError(err);
  }
}

export async function DELETE(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) return jsonError("Unauthorized", 401);
  return NextResponse.json(await clearCart(user));
}
