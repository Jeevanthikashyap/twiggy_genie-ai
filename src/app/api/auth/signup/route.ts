import { NextResponse } from "next/server";
import { z } from "zod";
import { signupUser } from "@/lib/auth";
import { jsonError } from "@/lib/http";

const SignupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().min(1),
  address: z.string().optional(),
  city: z.string().optional(),
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional(),
  allergens: z.array(z.string()).optional(),
  budget: z.number().positive().optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = SignupSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid signup payload", 400);
    }

    const { user, token } = await signupUser(parsed.data);
    const res = NextResponse.json({ user, token }, { status: 201 });
    res.cookies.set("twiggy_token", token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });
    return res;
  } catch (err) {
    if (err instanceof Error && err.message === "EMAIL_EXISTS") {
      return jsonError("An account with this email already exists.", 409, "EMAIL_EXISTS");
    }
    return jsonError(err instanceof Error ? err.message : "Signup failed", 500);
  }
}
