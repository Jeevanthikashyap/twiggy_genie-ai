import { NextResponse } from "next/server";
import { z } from "zod";
import { createEvalUserAndToken } from "@/lib/auth";
import { jsonError } from "@/lib/http";

const EvalTokenSchema = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).default("veg"),
  allergens: z.array(z.string()).default([]),
  city: z.string().min(1).default("Bengaluru"),
  budget: z.number().positive().default(500),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = EvalTokenSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid eval profile", 400);
    }

    const { token } = await createEvalUserAndToken(parsed.data);
    return NextResponse.json({ token }, { status: 201 });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to create eval token", 500);
  }
}
