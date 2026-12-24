import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth";
import { simulateOrderStep } from "@/lib/commerce";
import { handleCommerceError, jsonError } from "@/lib/http";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getUserFromRequest(req);
  if (!user) return jsonError("Unauthorized", 401);

  try {
    const { id } = await context.params;
    return NextResponse.json(await simulateOrderStep(user, id));
  } catch (err) {
    return handleCommerceError(err);
  }
}
