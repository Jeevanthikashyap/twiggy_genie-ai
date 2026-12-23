import { NextResponse } from "next/server";

export function jsonError(message: string, status = 400, code?: string) {
  return NextResponse.json(
    { error: message, ...(code ? { code } : {}) },
    { status }
  );
}

export function handleCommerceError(err: unknown) {
  const msg = err instanceof Error ? err.message : "Unknown error";
  if (
    msg.startsWith("DIET_VIOLATION") ||
    msg.startsWith("ALLERGEN_VIOLATION") ||
    msg.startsWith("HIGH_VALUE_CONFIRMATION_REQUIRED") ||
    msg.startsWith("RESTAURANT_CLOSED") ||
    msg.startsWith("DIFFERENT_RESTAURANT") ||
    msg.startsWith("EMPTY_CART") ||
    msg.startsWith("INVALID_CONFIRMATION") ||
    msg.startsWith("CONFIRMATION_ALREADY_USED") ||
    msg.startsWith("CONFIRMATION_EXPIRED") ||
    msg.startsWith("CANNOT_CANCEL")
  ) {
    const [code] = msg.split(":");
    return jsonError(msg, 400, code);
  }
  if (msg.includes("NOT_FOUND")) {
    return jsonError(msg, 404, msg);
  }
  return jsonError(msg, 500);
}
