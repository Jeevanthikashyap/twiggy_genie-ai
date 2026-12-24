import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserFromRequest, updateUserProfile } from "@/lib/auth";
import { jsonError } from "@/lib/http";

export async function GET(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) {
    return jsonError("Unauthorized", 401);
  }
  return NextResponse.json({ user });
}

const ProfileUpdateSchema = z.object({
  name: z.string().min(1).optional(),
  address: z.string().min(1).optional(),
  city: z.string().min(1).optional(),
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional(),
  allergens: z.array(z.string()).optional(),
  budget: z.number().positive().optional(),
});

export async function PATCH(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) {
    return jsonError("Unauthorized", 401);
  }
  try {
    const body = await req.json();
    const parsed = ProfileUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid profile update", 400);
    }
    const updated = await updateUserProfile(user.id, parsed.data);
    return NextResponse.json({ user: updated });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to update profile", 500);
  }
}
