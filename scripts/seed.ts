import fs from "fs";
import path from "path";
import { withTransaction } from "../src/lib/db";
import { hashPassword } from "../src/lib/auth";
import type { DietType } from "../src/lib/guardrails";

const envPath = path.resolve(process.cwd(), ".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf-8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) {
      const k = trimmed.slice(0, eq).trim();
      const v = trimmed.slice(eq + 1).trim();
      if (!process.env[k]) process.env[k] = v;
    }
  }
}

interface OfficialRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

interface OfficialDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

function mapVegType(vegType: OfficialDish["veg_type"]): DietType {
  if (vegType === "egg") return "eggetarian";
  if (vegType === "nonveg") return "nonveg";
  return "veg";
}

function mapSpiceLevel(level: number): "mild" | "medium" | "spicy" | "extra_spicy" {
  if (level <= 1) return "mild";
  if (level <= 3) return "medium";
  if (level === 4) return "spicy";
  return "extra_spicy";
}

async function seed() {
  const dataDir = path.resolve(process.cwd(), "data/official/twiggy_genie_v1");
  const restaurants: OfficialRestaurant[] = JSON.parse(
    fs.readFileSync(path.join(dataDir, "restaurants.json"), "utf-8")
  );
  const dishes: OfficialDish[] = JSON.parse(
    fs.readFileSync(path.join(dataDir, "dishes.json"), "utf-8")
  );

  const restMap = new Map(restaurants.map((r) => [r.id, r]));
  const avgPrepByRest = new Map<string, number>();
  for (const d of dishes) {
    const cur = avgPrepByRest.get(d.restaurant_id);
    avgPrepByRest.set(
      d.restaurant_id,
      cur === undefined ? d.prep_minutes : Math.round((cur + d.prep_minutes) / 2)
    );
  }

  console.log(
    `Seeding official Twiggy dataset (${restaurants.length} restaurants, ${dishes.length} dishes)...`
  );

  await withTransaction(async (client) => {
    await client.query(`
      TRUNCATE order_confirmations, orders, cart_items, carts, dishes, restaurants, sessions, users CASCADE;
    `);

    const now = Date.now();
    await client.query(
      `INSERT INTO users (id, email, password_hash, name, address, city, diet, allergens, budget, is_eval, created_at)
       VALUES
         ($1, $2, $3, $4, $5, $6, $7, $8, $9, 0, $10),
         ($11, $12, $13, $14, $15, $16, $17, $18, $19, 0, $20)`,
      [
        "usr_demo_veg",
        "veg@twiggy.in",
        hashPassword("password123"),
        "Aarav Sharma",
        "42, 100 Feet Road, Indiranagar",
        "Bengaluru",
        "veg",
        JSON.stringify(["peanut"]),
        400,
        now,
        "usr_demo_nonveg",
        "nonveg@twiggy.in",
        hashPassword("password123"),
        "Priya Nair",
        "18, Pali Hill, Bandra West",
        "Mumbai",
        "nonveg",
        JSON.stringify([]),
        600,
        now,
      ]
    );

    const restRows = restaurants.map((r) => [
      r.id,
      r.name,
      r.city,
      r.city,
      r.cuisine,
      r.description,
      r.rating,
      r.is_open ? 1 : 0,
      r.lat,
      r.lng,
      20 + r.price_band * 10,
      avgPrepByRest.get(r.id) ?? 18,
    ]);

    const restPlaceholders = restRows
      .map((_, idx) => {
        const o = idx * 12;
        return `($${o + 1},$${o + 2},$${o + 3},$${o + 4},$${o + 5},$${o + 6},$${o + 7},$${o + 8},$${o + 9},$${o + 10},$${o + 11},$${o + 12})`;
      })
      .join(",");
    await client.query(
      `INSERT INTO restaurants (id, name, city, area, cuisine, description, rating, is_open, lat, lng, delivery_fee, avg_prep_time_mins)
       VALUES ${restPlaceholders}`,
      restRows.flat()
    );

    const dishRows = dishes.map((d) => {
      const r = restMap.get(d.restaurant_id);
      return [
        d.id,
        d.restaurant_id,
        d.name,
        `${d.name} (${r?.cuisine || "Indian"})`,
        "Menu",
        r?.cuisine || "Indian",
        mapVegType(d.veg_type),
        d.jain_friendly ? 1 : 0,
        mapSpiceLevel(d.spice_level),
        JSON.stringify(d.allergens || []),
        d.price,
        d.prep_minutes,
        d.rating,
      ];
    });

    for (let start = 0; start < dishRows.length; start += 500) {
      const chunk = dishRows.slice(start, start + 500);
      const dishPlaceholders = chunk
        .map((_, idx) => {
          const o = idx * 13;
          return `($${o + 1},$${o + 2},$${o + 3},$${o + 4},$${o + 5},$${o + 6},$${o + 7},$${o + 8},$${o + 9},$${o + 10},$${o + 11},$${o + 12},$${o + 13},1)`;
        })
        .join(",");
      await client.query(
        `INSERT INTO dishes (id, restaurant_id, name, description, category, cuisine, diet_type, jain_friendly, spice_level, allergens, price, prep_time_mins, rating, available)
         VALUES ${dishPlaceholders}`,
        chunk.flat()
      );
    }

    console.log(
      `Seeded ${restaurants.length} official restaurants and ${dishes.length} official dishes.`
    );
  });

  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
