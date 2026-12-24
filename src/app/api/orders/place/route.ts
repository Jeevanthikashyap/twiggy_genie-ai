import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserFromRequest } from "@/lib/auth";
import { placeOrder } from "@/lib/commerce";
import { handleCommerceError, jsonError } from "@/lib/http";

const PlaceSchema = z.object({
  confirmation_id: z.string().min(1),
  high_value_confirmed: z.boolean().optional(),
});

export async function POST(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) return jsonError("Unauthorized", 401);

  try {
    const body = await req.json();
    const parsed = PlaceSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("confirmation_id from preview_order is required.", 400, "INVALID_CONFIRMATION");
    }
    return NextResponse.json(
      await placeOrder(user, parsed.data.confirmation_id, Boolean(parsed.data.high_value_confirmed)),
      { status: 201 }
    );
  } catch (err) {
    return handleCommerceError(err);
  }
}
