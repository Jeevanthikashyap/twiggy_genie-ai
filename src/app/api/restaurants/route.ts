import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth";
import { searchRestaurants } from "@/lib/commerce";
import { handleCommerceError, jsonError } from "@/lib/http";

export async function GET(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) return jsonError("Unauthorized", 401);

  try {
    const { searchParams } = new URL(req.url);
    const result = await searchRestaurants(user, {
      city: searchParams.get("city") || undefined,
      cuisine: searchParams.get("cuisine") || undefined,
      query: searchParams.get("query") || undefined,
      veg_only: searchParams.get("veg_only") === "true",
      max_price: searchParams.get("max_price") ? Number(searchParams.get("max_price")) : undefined,
      min_rating: searchParams.get("min_rating") ? Number(searchParams.get("min_rating")) : undefined,
      max_eta_mins: searchParams.get("max_eta_mins")
        ? Number(searchParams.get("max_eta_mins"))
        : undefined,
      open_only: searchParams.get("open_only") === "true",
      limit: searchParams.get("limit") ? Number(searchParams.get("limit")) : undefined,
    });
    return NextResponse.json(result);
  } catch (err) {
    return handleCommerceError(err);
  }
}
