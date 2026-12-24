import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth";
import { getMenu } from "@/lib/commerce";
import { handleCommerceError, jsonError } from "@/lib/http";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getUserFromRequest(req);
  if (!user) return jsonError("Unauthorized", 401);

  try {
    const { id } = await context.params;
    const { searchParams } = new URL(req.url);
    const result = await getMenu(user, id, {
      query: searchParams.get("query") || undefined,
      category: searchParams.get("category") || undefined,
      spice_level: searchParams.get("spice_level") || undefined,
      max_price: searchParams.get("max_price") ? Number(searchParams.get("max_price")) : undefined,
      safe_only: searchParams.get("safe_only") === "true",
    });
    return NextResponse.json(result);
  } catch (err) {
    return handleCommerceError(err);
  }
}
