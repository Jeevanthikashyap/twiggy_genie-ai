import { NextResponse } from "next/server";
import { deleteSession, extractBearerOrCookieToken } from "@/lib/auth";

export async function POST(req: Request) {
  const token = extractBearerOrCookieToken(req);
  if (token) {
    await deleteSession(token);
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.delete("twiggy_token");
  return res;
}
