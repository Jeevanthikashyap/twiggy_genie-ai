import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth";
import { listUserOrders } from "@/lib/commerce";
import { jsonError } from "@/lib/http";

export async function GET(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) return jsonError("Unauthorized", 401);
  return NextResponse.json({ orders: await listUserOrders(user) });
}
