import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth";
import { previewOrder } from "@/lib/commerce";
import { handleCommerceError, jsonError } from "@/lib/http";

export async function POST(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) return jsonError("Unauthorized", 401);

  try {
    const body = await req.json().catch(() => ({}));
    const highValueConfirmed = Boolean(body?.high_value_confirmed);
    return NextResponse.json(await previewOrder(user, highValueConfirmed));
  } catch (err) {
    return handleCommerceError(err);
  }
}
