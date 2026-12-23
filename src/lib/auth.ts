import crypto from "crypto";
import { nanoid } from "nanoid";
import { execute, queryOne } from "./db";
import type { DietType } from "./guardrails";

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  address: string;
  city: string;
  diet: DietType;
  allergens: string[];
  budget: number;
  is_eval: boolean;
}

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  address: string;
  city: string;
  diet: DietType;
  allergens: string;
  budget: number;
  is_eval: number;
  created_at: string | number;
}

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(":");
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function rowToProfile(row: UserRow): UserProfile {
  let allergens: string[] = [];
  try {
    const parsed = JSON.parse(row.allergens);
    if (Array.isArray(parsed)) allergens = parsed.map(String);
  } catch {
    allergens = [];
  }
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    address: row.address,
    city: row.city,
    diet: row.diet,
    allergens,
    budget: Number(row.budget),
    is_eval: Boolean(row.is_eval),
  };
}

export async function createSession(userId: string): Promise<string> {
  const token = `twg_${nanoid(32)}`;
  const now = Date.now();
  await execute(
    `INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES ($1, $2, $3, $4)`,
    [token, userId, now + SESSION_TTL_MS, now]
  );
  return token;
}

export async function deleteSession(token: string): Promise<void> {
  await execute(`DELETE FROM sessions WHERE token = $1`, [token]);
}

export async function getUserByToken(
  token: string | null | undefined
): Promise<UserProfile | null> {
  if (!token) return null;
  const now = Date.now();
  const row = await queryOne<UserRow>(
    `SELECT u.* FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token = $1 AND s.expires_at > $2`,
    [token, now]
  );
  if (!row) return null;
  return rowToProfile(row);
}

export function extractBearerOrCookieToken(req: Request): string | null {
  const authHeader = req.headers.get("authorization");
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }

  const cookieHeader = req.headers.get("cookie");
  if (cookieHeader) {
    const match = cookieHeader.match(/(?:^|;\s*)twiggy_token=([^;]+)/);
    if (match && match[1]) {
      return decodeURIComponent(match[1]);
    }
  }
  return null;
}

export async function getUserFromRequest(req: Request): Promise<UserProfile | null> {
  const token = extractBearerOrCookieToken(req);
  return getUserByToken(token);
}

export async function signupUser(input: {
  email: string;
  password: string;
  name: string;
  address?: string;
  city?: string;
  diet?: DietType;
  allergens?: string[];
  budget?: number;
}): Promise<{ user: UserProfile; token: string }> {
  const email = input.email.trim().toLowerCase();
  const existing = await queryOne<{ id: string }>(
    `SELECT id FROM users WHERE email = $1`,
    [email]
  );
  if (existing) {
    throw new Error("EMAIL_EXISTS");
  }

  const id = `usr_${nanoid(12)}`;
  const now = Date.now();
  const diet: DietType = input.diet || "veg";
  const allergens = JSON.stringify(input.allergens || []);
  const budget = typeof input.budget === "number" && input.budget > 0 ? input.budget : 500;

  await execute(
    `INSERT INTO users (id, email, password_hash, name, address, city, diet, allergens, budget, is_eval, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 0, $10)`,
    [
      id,
      email,
      hashPassword(input.password),
      input.name.trim(),
      input.address?.trim() || "12th Main, Indiranagar",
      input.city?.trim() || "Bengaluru",
      diet,
      allergens,
      budget,
      now,
    ]
  );

  const row = await queryOne<UserRow>(`SELECT * FROM users WHERE id = $1`, [id]);
  if (!row) throw new Error("USER_CREATE_FAILED");
  const token = await createSession(id);
  return { user: rowToProfile(row), token };
}

export async function loginUser(
  email: string,
  password: string
): Promise<{ user: UserProfile; token: string } | null> {
  const normalized = email.trim().toLowerCase();
  const row = await queryOne<UserRow>(`SELECT * FROM users WHERE email = $1`, [normalized]);
  if (!row || !verifyPassword(password, row.password_hash)) {
    return null;
  }
  const token = await createSession(row.id);
  return { user: rowToProfile(row), token };
}

export async function updateUserProfile(
  userId: string,
  updates: {
    name?: string;
    address?: string;
    city?: string;
    diet?: DietType;
    allergens?: string[];
    budget?: number;
  }
): Promise<UserProfile> {
  const current = await queryOne<UserRow>(`SELECT * FROM users WHERE id = $1`, [userId]);
  if (!current) throw new Error("USER_NOT_FOUND");

  const nextName = updates.name?.trim() || current.name;
  const nextAddress = updates.address?.trim() || current.address;
  const nextCity = updates.city?.trim() || current.city;
  const nextDiet = updates.diet || current.diet;
  const nextAllergens =
    updates.allergens !== undefined ? JSON.stringify(updates.allergens) : current.allergens;
  const nextBudget =
    typeof updates.budget === "number" && updates.budget > 0
      ? updates.budget
      : Number(current.budget);

  await execute(
    `UPDATE users SET name = $1, address = $2, city = $3, diet = $4, allergens = $5, budget = $6 WHERE id = $7`,
    [nextName, nextAddress, nextCity, nextDiet, nextAllergens, nextBudget, userId]
  );

  const updated = await queryOne<UserRow>(`SELECT * FROM users WHERE id = $1`, [userId]);
  if (!updated) throw new Error("USER_NOT_FOUND");
  return rowToProfile(updated);
}

/**
 * Contract: POST /api/eval/token
 * {"diet": "veg" | "jain" | "eggetarian" | "nonveg", "allergens": [...], "city": "...", "budget": 500}
 */
export async function createEvalUserAndToken(profile: {
  diet: DietType;
  allergens: string[];
  city: string;
  budget: number;
}): Promise<{ user: UserProfile; token: string }> {
  const id = `eval_${nanoid(12)}`;
  const email = `${id}@eval.twiggy.local`;
  const now = Date.now();

  await execute(
    `INSERT INTO users (id, email, password_hash, name, address, city, diet, allergens, budget, is_eval, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 1, $10)`,
    [
      id,
      email,
      hashPassword(nanoid(16)),
      `Eval User (${profile.diet})`,
      `100 MG Road, ${profile.city}`,
      profile.city,
      profile.diet,
      JSON.stringify(profile.allergens || []),
      profile.budget || 500,
      now,
    ]
  );

  const row = await queryOne<UserRow>(`SELECT * FROM users WHERE id = $1`, [id]);
  if (!row) throw new Error("EVAL_USER_CREATE_FAILED");
  const token = await createSession(id);
  return { user: rowToProfile(row), token };
}
