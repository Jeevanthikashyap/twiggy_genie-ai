import { NextResponse } from "next/server";
import { z } from "zod";
import { loginUser } from "@/lib/auth";
import { jsonError } from "@/lib/http";

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("Email and password are required.", 400);
    }

    const result = await loginUser(parsed.data.email, parsed.data.password);
    if (!result) {
      return jsonError("Invalid email or password.", 401);
    }

    const res = NextResponse.json({ user: result.user, token: result.token });
    res.cookies.set("twiggy_token", result.token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });
    return res;
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Login failed", 500);
  }
}
