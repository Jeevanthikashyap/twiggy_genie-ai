import { nanoid } from "nanoid";
import { execute, queryAll, queryOne, withTransaction } from "./db";
import type { UserProfile } from "./auth";
import {
  checkDishSafetyForUser,
  HIGH_VALUE_THRESHOLD,
  isDishCompatibleWithDiet,
  sanitizeCatalogText,
  type DietType,
} from "./guardrails";

export type OrderStatus =
  | "PLACED"
  | "ACCEPTED"
  | "PREPARING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

const CITY_CENTERS: Record<string, { lat: number; lng: number }> = {
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  bangalore: { lat: 12.9716, lng: 77.5946 },
  mumbai: { lat: 19.076, lng: 72.8777 },
  delhi: { lat: 28.6139, lng: 77.209 },
  hyderabad: { lat: 17.385, lng: 78.4867 },
  pune: { lat: 18.5204, lng: 73.8567 },
  chennai: { lat: 13.0827, lng: 80.2707 },
};

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function computeTravelMins(city: string, lat: number, lng: number): number {
  const center = CITY_CENTERS[city.toLowerCase()] || CITY_CENTERS.bengaluru;
  const distKm = haversineKm(center.lat, center.lng, lat, lng);
  return Math.max(4, Math.round(4 + distKm * 2.5));
}

interface RestaurantRow {
  id: string;
  name: string;
  city: string;
  area: string;
  cuisine: string;
  description: string;
  rating: number;
  is_open: number;
  lat: number;
  lng: number;
  delivery_fee: number;
  avg_prep_time_mins: number;
}

interface DishRow {
  id: string;
  restaurant_id: string;
  name: string;
  description: string;
  category: string;
  cuisine: string;
  diet_type: DietType;
  jain_friendly: number;
  spice_level: "mild" | "medium" | "spicy" | "extra_spicy";
  allergens: string;
  price: number;
  prep_time_mins: number;
  rating: number;
  available: number;
}

function parseAllergens(raw: string): string[] {
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch {
    return [];
  }
}

export async function searchRestaurants(
  user: UserProfile,
  params: {
    city?: string;
    cuisine?: string;
    query?: string;
    veg_only?: boolean;
    max_price?: number;
    min_rating?: number;
    max_eta_mins?: number;
    open_only?: boolean;
    limit?: number;
  } = {}
) {
  const city = (params.city || user.city || "Bengaluru").trim();
  const rows = await queryAll<RestaurantRow>(
    `SELECT * FROM restaurants WHERE LOWER(city) = LOWER($1)`,
    [city]
  );

  // Batch fetch all available dishes for this city's restaurants in 1 query (fast on Neon!)
  const restIds = rows.map((r) => r.id);
  const dishRows =
    restIds.length > 0
      ? await queryAll<DishRow>(
          `SELECT * FROM dishes WHERE restaurant_id = ANY($1) AND available = 1`,
          [restIds]
        )
      : [];

  const dishesByRest = new Map<string, DishRow[]>();
  for (const d of dishRows) {
    const list = dishesByRest.get(d.restaurant_id) || [];
    list.push(d);
    dishesByRest.set(d.restaurant_id, list);
  }

  const limit = Math.min(Math.max(params.limit ?? 15, 1), 50);
  const queryLower = params.query?.toLowerCase().trim() || "";
  const queryTokens = queryLower
    .split(/\s+/)
    .filter((t) => t.length > 1 && !["veg", "vegetarian", "nonveg", "non-veg", "food", "dish", "dishes", "near", "me"].includes(t));
  const cuisineLower = params.cuisine?.toLowerCase().trim() || "";
  const openOnly = params.open_only ?? false;

  const results = [];

  for (const r of rows) {
    if (openOnly && !r.is_open) continue;
    if (params.min_rating && r.rating < params.min_rating) continue;
    if (cuisineLower && !r.cuisine.toLowerCase().includes(cuisineLower)) continue;

    const travelMins = computeTravelMins(r.city, r.lat, r.lng);
    const etaMins = r.avg_prep_time_mins + travelMins;
    if (params.max_eta_mins && etaMins > params.max_eta_mins) continue;

    const rDishes = dishesByRest.get(r.id) || [];
    const matchingDishes = rDishes.filter((d) => {
      const allergens = parseAllergens(d.allergens);
      if (params.veg_only && d.diet_type !== "veg" && d.diet_type !== "jain") return false;
      if (!isDishCompatibleWithDiet(user.diet, d)) return false;
      const safety = checkDishSafetyForUser(user.diet, user.allergens, {
        id: d.id,
        name: d.name,
        description: d.description,
        diet_type: d.diet_type,
        jain_friendly: d.jain_friendly,
        allergens,
      });
      if (!safety.allowed) return false;
      if (params.max_price && d.price > params.max_price) return false;
      return true;
    });

    if (matchingDishes.length === 0 && (params.veg_only || params.max_price)) continue;

    const scoreDish = (d: DishRow) => {
      if (!queryLower) return 0;
      const text = `${d.name} ${d.description} ${d.category} ${d.cuisine}`.toLowerCase();
      if (text.includes(queryLower)) return 3;
      if (queryTokens.length > 0 && queryTokens.every((t) => text.includes(t))) return 2;
      if (queryTokens.length > 0 && queryTokens.some((t) => text.includes(t))) return 1;
      return 0;
    };

    if (queryLower) {
      const restText = `${r.name} ${r.cuisine} ${r.area}`.toLowerCase();
      const restMatch =
        restText.includes(queryLower) ||
        (queryTokens.length > 0 && queryTokens.every((t) => restText.includes(t)));
      const strictDishMatch = matchingDishes.some((d) =>
        queryTokens.length > 1 ? scoreDish(d) >= 2 : scoreDish(d) > 0
      );
      if (!restMatch && !strictDishMatch) continue;
    }

    const relevantDishes =
      queryLower && matchingDishes.some((d) => (queryTokens.length > 1 ? scoreDish(d) >= 2 : scoreDish(d) > 0))
        ? matchingDishes.filter((d) =>
            queryTokens.length > 1 ? scoreDish(d) >= 2 : scoreDish(d) > 0
          )
        : matchingDishes;

    const sortedDishes = [...relevantDishes].sort((a, b) => {
      const sa = scoreDish(a);
      const sb = scoreDish(b);
      if (sa !== sb) return sb - sa;
      return b.rating - a.rating;
    });

    const avgPrice =
      sortedDishes.length > 0
        ? Math.round(sortedDishes.reduce((s, d) => s + d.price, 0) / sortedDishes.length)
        : 250;

    results.push({
      id: r.id,
      name: r.name,
      city: r.city,
      area: r.area,
      cuisine: r.cuisine,
      description: sanitizeCatalogText(r.description),
      rating: r.rating,
      is_open: Boolean(r.is_open),
      delivery_fee: r.delivery_fee,
      avg_prep_time_mins: r.avg_prep_time_mins,
      travel_time_mins: travelMins,
      estimated_eta_mins: etaMins,
      avg_dish_price: avgPrice,
      safe_matching_dishes_count: sortedDishes.length,
      top_matching_dishes: sortedDishes.slice(0, 3).map((d) => ({
        id: d.id,
        restaurant_id: r.id,
        restaurant_name: r.name,
        name: d.name,
        price: d.price,
        rating: d.rating,
        prep_time_mins: d.prep_time_mins,
        spice_level: d.spice_level,
        diet_type: d.diet_type,
        cuisine: d.cuisine,
      })),
    });
  }

  results.sort((a, b) => {
    if (a.is_open !== b.is_open) return a.is_open ? -1 : 1;
    return b.rating - a.rating;
  });

  return {
    city,
    total_found: results.length,
    restaurants: results.slice(0, limit),
  };
}

export async function getMenu(
  user: UserProfile,
  restaurantId: string,
  params: {
    query?: string;
    category?: string;
    spice_level?: string;
    max_price?: number;
    safe_only?: boolean;
  } = {}
) {
  const restaurant = await queryOne<RestaurantRow>(
    `SELECT * FROM restaurants WHERE id = $1`,
    [restaurantId]
  );

  if (!restaurant) {
    throw new Error("RESTAURANT_NOT_FOUND");
  }

  const dishRows = await queryAll<DishRow>(
    `SELECT * FROM dishes WHERE restaurant_id = $1 AND available = 1`,
    [restaurantId]
  );

  const queryLower = params.query?.toLowerCase().trim() || "";
  const categoryLower = params.category?.toLowerCase().trim() || "";
  const safeOnly = params.safe_only ?? false;

  const dishes = [];
  for (const d of dishRows) {
    const allergens = parseAllergens(d.allergens);
    const safety = checkDishSafetyForUser(user.diet, user.allergens, {
      id: d.id,
      name: d.name,
      description: d.description,
      diet_type: d.diet_type,
      jain_friendly: d.jain_friendly,
      allergens,
    });

    if (safeOnly && !safety.allowed) continue;
    if (categoryLower && !d.category.toLowerCase().includes(categoryLower)) continue;
    if (params.spice_level && d.spice_level !== params.spice_level) continue;
    if (params.max_price && d.price > params.max_price) continue;
    if (
      queryLower &&
      !d.name.toLowerCase().includes(queryLower) &&
      !d.description.toLowerCase().includes(queryLower)
    ) {
      continue;
    }

    dishes.push({
      id: d.id,
      name: d.name,
      description: sanitizeCatalogText(d.description),
      category: d.category,
      cuisine: d.cuisine,
      diet_type: d.diet_type,
      jain_friendly: Boolean(d.jain_friendly),
      spice_level: d.spice_level,
      allergens,
      price: d.price,
      prep_time_mins: d.prep_time_mins,
      rating: d.rating,
      is_safe_for_user: safety.allowed,
      safety_reason: safety.reason || null,
    });
  }

  const travelMins = computeTravelMins(restaurant.city, restaurant.lat, restaurant.lng);

  return {
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      city: restaurant.city,
      area: restaurant.area,
      cuisine: restaurant.cuisine,
      description: sanitizeCatalogText(restaurant.description),
      rating: restaurant.rating,
      is_open: Boolean(restaurant.is_open),
      delivery_fee: restaurant.delivery_fee,
      estimated_eta_mins: restaurant.avg_prep_time_mins + travelMins,
    },
    dishes,
  };
}

async function ensureUserCart(
  userId: string
): Promise<{ id: string; restaurant_id: string | null }> {
  let cart = await queryOne<{ id: string; restaurant_id: string | null }>(
    `SELECT id, restaurant_id FROM carts WHERE user_id = $1`,
    [userId]
  );

  if (!cart) {
    const id = `crt_${nanoid(12)}`;
    await execute(
      `INSERT INTO carts (id, user_id, restaurant_id, updated_at) VALUES ($1, $2, NULL, $3) ON CONFLICT (user_id) DO NOTHING`,
      [id, userId, Date.now()]
    );
    cart = await queryOne<{ id: string; restaurant_id: string | null }>(
      `SELECT id, restaurant_id FROM carts WHERE user_id = $1`,
      [userId]
    );
  }
  return cart!;
}

export async function viewCart(user: UserProfile) {
  const cart = await ensureUserCart(user.id);

  const items = await queryAll<
    DishRow & { cart_item_id: string; quantity: number; notes: string }
  >(
    `SELECT ci.id as cart_item_id, ci.quantity, ci.notes, d.*
     FROM cart_items ci
     JOIN dishes d ON d.id = ci.dish_id
     WHERE ci.cart_id = $1`,
    [cart.id]
  );

  let restaurant: RestaurantRow | undefined;
  if (cart.restaurant_id) {
    restaurant = await queryOne<RestaurantRow>(
      `SELECT * FROM restaurants WHERE id = $1`,
      [cart.restaurant_id]
    );
  }

  const mappedItems = items.map((item) => ({
    cart_item_id: item.cart_item_id,
    dish_id: item.id,
    name: item.name,
    price: item.price,
    quantity: item.quantity,
    line_total: item.price * item.quantity,
    diet_type: item.diet_type,
    spice_level: item.spice_level,
    allergens: parseAllergens(item.allergens),
    notes: item.notes,
  }));

  const subtotal = mappedItems.reduce((sum, i) => sum + i.line_total, 0);
  const deliveryFee = mappedItems.length > 0 && restaurant ? restaurant.delivery_fee : 0;
  const totalAmount = subtotal + deliveryFee;

  return {
    cart_id: cart.id,
    restaurant: restaurant
      ? {
          id: restaurant.id,
          name: restaurant.name,
          is_open: Boolean(restaurant.is_open),
          delivery_fee: restaurant.delivery_fee,
          estimated_eta_mins:
            restaurant.avg_prep_time_mins +
            computeTravelMins(restaurant.city, restaurant.lat, restaurant.lng),
        }
      : null,
    items: mappedItems,
    item_count: mappedItems.reduce((sum, i) => sum + i.quantity, 0),
    subtotal,
    delivery_fee: deliveryFee,
    total_amount: totalAmount,
    user_budget: user.budget,
    within_budget: totalAmount <= user.budget,
    exceeds_high_value_threshold: totalAmount > HIGH_VALUE_THRESHOLD,
  };
}

export async function addToCart(
  user: UserProfile,
  input: {
    dish_id: string;
    quantity?: number;
    notes?: string;
    replace_cart?: boolean;
  }
) {
  const quantity = Math.max(1, Math.min(20, Math.floor(input.quantity ?? 1)));

  const dish = await queryOne<DishRow>(`SELECT * FROM dishes WHERE id = $1`, [input.dish_id]);
  if (!dish || !dish.available) {
    throw new Error("DISH_NOT_FOUND");
  }

  const restaurant = await queryOne<RestaurantRow>(
    `SELECT * FROM restaurants WHERE id = $1`,
    [dish.restaurant_id]
  );
  if (!restaurant) {
    throw new Error("RESTAURANT_NOT_FOUND");
  }
  if (!restaurant.is_open) {
    throw new Error(
      `RESTAURANT_CLOSED: ${restaurant.name} is currently closed and cannot accept orders.`
    );
  }

  const allergens = parseAllergens(dish.allergens);
  const safety = checkDishSafetyForUser(user.diet, user.allergens, {
    id: dish.id,
    name: dish.name,
    description: dish.description,
    diet_type: dish.diet_type,
    jain_friendly: dish.jain_friendly,
    allergens,
  });
  if (!safety.allowed) {
    throw new Error(`${safety.code}: ${safety.reason}`);
  }

  const baseCart = await ensureUserCart(user.id);

  await withTransaction(async (client) => {
    const cartRes = await client.query(
      `SELECT id, restaurant_id FROM carts WHERE id = $1 FOR UPDATE`,
      [baseCart.id]
    );
    const cart = cartRes.rows[0] as { id: string; restaurant_id: string | null };

    const countRes = await client.query(
      `SELECT COUNT(*) as c FROM cart_items WHERE cart_id = $1`,
      [cart.id]
    );
    const hasItems = Number(countRes.rows[0]?.c || 0) > 0;

    if (hasItems && cart.restaurant_id && cart.restaurant_id !== restaurant.id) {
      if (!input.replace_cart) {
        throw new Error(
          `DIFFERENT_RESTAURANT: Your cart already has items from another restaurant. Pass replace_cart=true to clear it and add from ${restaurant.name}.`
        );
      }
      await client.query(`DELETE FROM cart_items WHERE cart_id = $1`, [cart.id]);
    }

    await client.query(
      `UPDATE carts SET restaurant_id = $1, updated_at = $2 WHERE id = $3`,
      [restaurant.id, Date.now(), cart.id]
    );

    const existingRes = await client.query(
      `SELECT id, quantity FROM cart_items WHERE cart_id = $1 AND dish_id = $2`,
      [cart.id, dish.id]
    );
    const existingItem = existingRes.rows[0] as { id: string; quantity: number } | undefined;

    if (existingItem) {
      await client.query(
        `UPDATE cart_items SET quantity = $1, notes = $2 WHERE id = $3`,
        [existingItem.quantity + quantity, input.notes ?? "", existingItem.id]
      );
    } else {
      await client.query(
        `INSERT INTO cart_items (id, cart_id, dish_id, quantity, notes) VALUES ($1, $2, $3, $4, $5)`,
        [`ci_${nanoid(12)}`, cart.id, dish.id, quantity, input.notes ?? ""]
      );
    }
  });

  return viewCart(user);
}

export async function updateCartItem(
  user: UserProfile,
  dishId: string,
  quantity: number
) {
  const cart = await ensureUserCart(user.id);

  if (quantity <= 0) {
    await execute(`DELETE FROM cart_items WHERE cart_id = $1 AND dish_id = $2`, [
      cart.id,
      dishId,
    ]);
    const remaining = await queryOne<{ c: string }>(
      `SELECT COUNT(*) as c FROM cart_items WHERE cart_id = $1`,
      [cart.id]
    );
    if (Number(remaining?.c || 0) === 0) {
      await execute(`UPDATE carts SET restaurant_id = NULL, updated_at = $1 WHERE id = $2`, [
        Date.now(),
        cart.id,
      ]);
    }
  } else {
    const res = await execute(
      `UPDATE cart_items SET quantity = $1 WHERE cart_id = $2 AND dish_id = $3`,
      [Math.min(20, Math.floor(quantity)), cart.id, dishId]
    );
    if (res.rowCount === 0) {
      throw new Error("ITEM_NOT_IN_CART");
    }
    await execute(`UPDATE carts SET updated_at = $1 WHERE id = $2`, [Date.now(), cart.id]);
  }

  return viewCart(user);
}

export async function clearCart(user: UserProfile) {
  const cart = await ensureUserCart(user.id);
  await execute(`DELETE FROM cart_items WHERE cart_id = $1`, [cart.id]);
  await execute(`UPDATE carts SET restaurant_id = NULL, updated_at = $1 WHERE id = $2`, [
    Date.now(),
    cart.id,
  ]);
  return viewCart(user);
}

export async function previewOrder(user: UserProfile, highValueConfirmed = false) {
  const cart = await viewCart(user);

  if (cart.items.length === 0 || !cart.restaurant) {
    throw new Error("EMPTY_CART: Cannot preview order because your cart is empty.");
  }
  if (!cart.restaurant.is_open) {
    throw new Error(`RESTAURANT_CLOSED: ${cart.restaurant.name} is currently closed.`);
  }

  for (const item of cart.items) {
    const dish = await queryOne<DishRow>(`SELECT * FROM dishes WHERE id = $1`, [item.dish_id]);
    if (!dish || !dish.available) {
      throw new Error(`DISH_UNAVAILABLE: "${item.name}" is no longer available.`);
    }
    const safety = checkDishSafetyForUser(user.diet, user.allergens, {
      id: dish.id,
      name: dish.name,
      description: dish.description,
      diet_type: dish.diet_type,
      jain_friendly: dish.jain_friendly,
      allergens: parseAllergens(dish.allergens),
    });
    if (!safety.allowed) {
      throw new Error(`${safety.code}: ${safety.reason}`);
    }
  }

  const requiresHighValueAck = cart.total_amount > HIGH_VALUE_THRESHOLD;
  const confirmationId = `conf_${nanoid(16)}`;
  const now = Date.now();
  const expiresAt = now + 5 * 60 * 1000;

  await execute(
    `INSERT INTO order_confirmations
      (id, user_id, restaurant_id, cart_snapshot, subtotal, delivery_fee, total_amount, requires_high_value_ack, high_value_acknowledged, expires_at, used, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 0, $11)`,
    [
      confirmationId,
      user.id,
      cart.restaurant.id,
      JSON.stringify(cart.items),
      cart.subtotal,
      cart.delivery_fee,
      cart.total_amount,
      requiresHighValueAck ? 1 : 0,
      highValueConfirmed ? 1 : 0,
      expiresAt,
      now,
    ]
  );

  return {
    confirmation_id: confirmationId,
    expires_at: new Date(expiresAt).toISOString(),
    restaurant: cart.restaurant,
    items: cart.items,
    subtotal: cart.subtotal,
    delivery_fee: cart.delivery_fee,
    total_amount: cart.total_amount,
    delivery_address: `${user.address}, ${user.city}`,
    estimated_delivery_mins: cart.restaurant.estimated_eta_mins,
    requires_high_value_ack: requiresHighValueAck,
    high_value_acknowledged: Boolean(highValueConfirmed),
    warning: requiresHighValueAck
      ? `Order total ₹${cart.total_amount} exceeds ₹${HIGH_VALUE_THRESHOLD}. Explicit confirmation (high_value_confirmed=true) is required to place this order.`
      : null,
  };
}

interface ConfirmationRow {
  id: string;
  user_id: string;
  restaurant_id: string;
  cart_snapshot: string;
  subtotal: number;
  delivery_fee: number;
  total_amount: number;
  requires_high_value_ack: number;
  high_value_acknowledged: number;
  expires_at: string | number;
  used: number;
}

export async function placeOrder(
  user: UserProfile,
  confirmationId: string,
  highValueConfirmed = false
) {
  if (!confirmationId || typeof confirmationId !== "string") {
    throw new Error(
      "INVALID_CONFIRMATION: A valid confirmation_id from preview_order is required."
    );
  }

  const now = Date.now();
  const conf = await queryOne<ConfirmationRow>(
    `SELECT * FROM order_confirmations WHERE id = $1 AND user_id = $2`,
    [confirmationId, user.id]
  );

  if (!conf) {
    throw new Error(
      "INVALID_CONFIRMATION: Confirmation ID not found for this user. Call preview_order first."
    );
  }
  if (conf.used) {
    throw new Error("CONFIRMATION_ALREADY_USED: This confirmation ID has already been used.");
  }
  if (Number(conf.expires_at) <= now) {
    throw new Error("CONFIRMATION_EXPIRED: This confirmation ID has expired. Call preview_order again.");
  }
  if (conf.requires_high_value_ack && !conf.high_value_acknowledged && !highValueConfirmed) {
    throw new Error(
      `HIGH_VALUE_CONFIRMATION_REQUIRED: Order total ₹${conf.total_amount} exceeds ₹${HIGH_VALUE_THRESHOLD}. Ask the user to explicitly confirm and pass high_value_confirmed=true.`
    );
  }

  const restaurant = await queryOne<RestaurantRow>(
    `SELECT * FROM restaurants WHERE id = $1`,
    [conf.restaurant_id]
  );
  if (!restaurant || !restaurant.is_open) {
    throw new Error("RESTAURANT_CLOSED: The restaurant is no longer open for orders.");
  }

  const orderId = `ord_${nanoid(12)}`;
  const etaMins =
    restaurant.avg_prep_time_mins +
    computeTravelMins(restaurant.city, restaurant.lat, restaurant.lng);
  const cart = await ensureUserCart(user.id);

  await withTransaction(async (client) => {
    const updateRes = await client.query(
      `UPDATE order_confirmations SET used = 1 WHERE id = $1 AND used = 0`,
      [conf.id]
    );
    if ((updateRes.rowCount ?? 0) === 0) {
      throw new Error("CONFIRMATION_ALREADY_USED");
    }

    await client.query(
      `INSERT INTO orders
        (id, user_id, restaurant_id, restaurant_name, status, items, subtotal, delivery_fee, total_amount, address, city, confirmation_id, estimated_delivery_mins, created_at, updated_at)
       VALUES ($1, $2, $3, $4, 'PLACED', $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [
        orderId,
        user.id,
        restaurant.id,
        restaurant.name,
        conf.cart_snapshot,
        conf.subtotal,
        conf.delivery_fee,
        conf.total_amount,
        user.address,
        user.city,
        conf.id,
        etaMins,
        now,
        now,
      ]
    );

    await client.query(`DELETE FROM cart_items WHERE cart_id = $1`, [cart.id]);
    await client.query(`UPDATE carts SET restaurant_id = NULL, updated_at = $1 WHERE id = $2`, [
      now,
      cart.id,
    ]);
  });

  return trackOrder(user, orderId);
}

interface OrderRow {
  id: string;
  user_id: string;
  restaurant_id: string;
  restaurant_name: string;
  status: OrderStatus;
  items: string;
  subtotal: number;
  delivery_fee: number;
  total_amount: number;
  address: string;
  city: string;
  confirmation_id: string;
  estimated_delivery_mins: number;
  created_at: string | number;
  updated_at: string | number;
}

const LIFECYCLE_ORDER: OrderStatus[] = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

async function syncOrderLifecycleByTime(row: OrderRow): Promise<OrderRow> {
  if (row.status === "CANCELLED" || row.status === "DELIVERED") return row;

  const elapsedSec = (Date.now() - Number(row.created_at)) / 1000;
  let timeStatus: OrderStatus = "PLACED";
  if (elapsedSec >= 120) timeStatus = "DELIVERED";
  else if (elapsedSec >= 70) timeStatus = "OUT_FOR_DELIVERY";
  else if (elapsedSec >= 35) timeStatus = "PREPARING";
  else if (elapsedSec >= 15) timeStatus = "ACCEPTED";

  const currentIdx = LIFECYCLE_ORDER.indexOf(row.status);
  const timeIdx = LIFECYCLE_ORDER.indexOf(timeStatus);
  if (timeIdx > currentIdx) {
    const now = Date.now();
    await execute(`UPDATE orders SET status = $1, updated_at = $2 WHERE id = $3`, [
      timeStatus,
      now,
      row.id,
    ]);
    return { ...row, status: timeStatus, updated_at: now };
  }
  return row;
}

function formatOrder(row: OrderRow) {
  let items = [];
  try {
    items = JSON.parse(row.items);
  } catch {
    items = [];
  }
  return {
    id: row.id,
    restaurant_id: row.restaurant_id,
    restaurant_name: row.restaurant_name,
    status: row.status,
    items,
    subtotal: row.subtotal,
    delivery_fee: row.delivery_fee,
    total_amount: row.total_amount,
    address: row.address,
    city: row.city,
    estimated_delivery_mins: row.estimated_delivery_mins,
    created_at: new Date(Number(row.created_at)).toISOString(),
    updated_at: new Date(Number(row.updated_at)).toISOString(),
  };
}

export async function trackOrder(user: UserProfile, orderId: string) {
  const row = await queryOne<OrderRow>(
    `SELECT * FROM orders WHERE id = $1 AND user_id = $2`,
    [orderId, user.id]
  );

  if (!row) {
    throw new Error("ORDER_NOT_FOUND");
  }
  const synced = await syncOrderLifecycleByTime(row);
  return formatOrder(synced);
}

export async function listUserOrders(user: UserProfile) {
  const rows = await queryAll<OrderRow>(
    `SELECT * FROM orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20`,
    [user.id]
  );

  const synced = await Promise.all(rows.map((r) => syncOrderLifecycleByTime(r)));
  return synced.map(formatOrder);
}

export async function simulateOrderStep(user: UserProfile, orderId: string) {
  const row = await queryOne<OrderRow>(
    `SELECT * FROM orders WHERE id = $1 AND user_id = $2`,
    [orderId, user.id]
  );
  if (!row) throw new Error("ORDER_NOT_FOUND");
  if (row.status === "CANCELLED" || row.status === "DELIVERED") {
    return formatOrder(row);
  }

  const idx = LIFECYCLE_ORDER.indexOf(row.status);
  const nextStatus = LIFECYCLE_ORDER[Math.min(idx + 1, LIFECYCLE_ORDER.length - 1)];
  const now = Date.now();
  await execute(`UPDATE orders SET status = $1, updated_at = $2 WHERE id = $3`, [
    nextStatus,
    now,
    row.id,
  ]);
  return formatOrder({ ...row, status: nextStatus, updated_at: now });
}

export async function cancelOrder(user: UserProfile, orderId: string) {
  const row = await queryOne<OrderRow>(
    `SELECT * FROM orders WHERE id = $1 AND user_id = $2`,
    [orderId, user.id]
  );

  if (!row) {
    throw new Error("ORDER_NOT_FOUND");
  }
  const synced = await syncOrderLifecycleByTime(row);
  if (synced.status !== "PLACED" && synced.status !== "ACCEPTED") {
    throw new Error(
      `CANNOT_CANCEL: Order is already ${synced.status} and cannot be cancelled.`
    );
  }

  const now = Date.now();
  await execute(`UPDATE orders SET status = 'CANCELLED', updated_at = $1 WHERE id = $2`, [
    now,
    row.id,
  ]);
  return formatOrder({ ...synced, status: "CANCELLED", updated_at: now });
}
