import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { UserProfile } from "./auth";
import {
  addToCart,
  cancelOrder,
  getMenu,
  placeOrder,
  previewOrder,
  searchRestaurants,
  trackOrder,
  viewCart,
} from "./commerce";

function okResult(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

function errResult(err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  return {
    isError: true,
    content: [{ type: "text" as const, text: JSON.stringify({ error: message }) }],
  };
}

export function createTwiggyMcpServer(user: UserProfile): McpServer {
  const server = new McpServer({
    name: "twiggy-genie-mcp",
    version: "0.1.0",
  });

  server.registerTool(
    "search_restaurants",
    {
      description:
        "Search Twiggy restaurants by city, cuisine, dish/keyword, veg_only, max_price, min_rating, max_eta_mins, or open_only. Automatically respects the authenticated user's diet and allergens.",
      inputSchema: {
        city: z.string().optional().describe("City name (defaults to user's profile city)"),
        cuisine: z.string().optional().describe("Cuisine filter, e.g. North Indian, South Indian, Biryani, Chinese"),
        query: z.string().optional().describe("Keyword matching restaurant name, area, or dish name"),
        veg_only: z.boolean().optional().describe("Filter for vegetarian/Jain dishes only"),
        max_price: z.number().positive().optional().describe("Max dish price in INR"),
        min_rating: z.number().min(1).max(5).optional().describe("Minimum restaurant rating"),
        max_eta_mins: z.number().positive().optional().describe("Maximum estimated delivery ETA in minutes"),
        open_only: z.boolean().optional().describe("Only return currently open restaurants"),
        limit: z.number().int().min(1).max(50).optional().describe("Max results to return (default 15)"),
      },
    },
    async (args) => {
      try {
        return okResult(await searchRestaurants(user, args));
      } catch (err) {
        return errResult(err);
      }
    }
  );

  server.registerTool(
    "get_menu",
    {
      description:
        "Get the menu for a specific restaurant by restaurant_id, with optional filters and per-user safety annotations.",
      inputSchema: {
        restaurant_id: z.string().min(1).describe("Restaurant ID (e.g. rest_001)"),
        query: z.string().optional().describe("Search dish name or description"),
        category: z.string().optional().describe("Menu category filter"),
        spice_level: z.enum(["mild", "medium", "spicy", "extra_spicy"]).optional(),
        max_price: z.number().positive().optional().describe("Max dish price in INR"),
        safe_only: z.boolean().optional().describe("If true, only return dishes compatible with user's diet and allergens"),
      },
    },
    async ({ restaurant_id, ...filters }) => {
      try {
        return okResult(await getMenu(user, restaurant_id, filters));
      } catch (err) {
        return errResult(err);
      }
    }
  );

  server.registerTool(
    "add_to_cart",
    {
      description:
        "Add a dish to the user's cart. Enforces closed-restaurant checks, diet compatibility, and allergen safety in code.",
      inputSchema: {
        dish_id: z.string().min(1).describe("Dish ID to add"),
        quantity: z.number().int().min(1).max(20).optional().describe("Quantity (default 1)"),
        notes: z.string().optional().describe("Special cooking instructions"),
        replace_cart: z.boolean().optional().describe("If true, clears existing items from another restaurant first"),
      },
    },
    async (args) => {
      try {
        return okResult(await addToCart(user, args));
      } catch (err) {
        return errResult(err);
      }
    }
  );

  server.registerTool(
    "view_cart",
    {
      description: "View the authenticated user's current cart, subtotal, delivery fee, total, and budget status.",
      inputSchema: {},
    },
    async () => {
      try {
        return okResult(await viewCart(user));
      } catch (err) {
        return errResult(err);
      }
    }
  );

  server.registerTool(
    "preview_order",
    {
      description:
        "Preview the current cart as an order and generate a time-limited confirmation_id required by place_order. Flags orders above ₹2,000 for explicit confirmation.",
      inputSchema: {
        high_value_confirmed: z
          .boolean()
          .optional()
          .describe("Set true only after user explicitly confirms an order over ₹2,000"),
      },
    },
    async ({ high_value_confirmed }) => {
      try {
        return okResult(await previewOrder(user, Boolean(high_value_confirmed)));
      } catch (err) {
        return errResult(err);
      }
    }
  );

  server.registerTool(
    "place_order",
    {
      description:
        "Place an order using a valid, unexpired confirmation_id returned by preview_order. Never succeeds without a valid confirmation_id.",
      inputSchema: {
        confirmation_id: z.string().min(1).describe("Confirmation ID from preview_order"),
        high_value_confirmed: z
          .boolean()
          .optional()
          .describe("Required true if order total exceeds ₹2,000"),
      },
    },
    async ({ confirmation_id, high_value_confirmed }) => {
      try {
        return okResult(await placeOrder(user, confirmation_id, Boolean(high_value_confirmed)));
      } catch (err) {
        return errResult(err);
      }
    }
  );

  server.registerTool(
    "track_order",
    {
      description:
        "Track the live status of an order (PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED).",
      inputSchema: {
        order_id: z.string().min(1).describe("Order ID (e.g. ord_...)"),
      },
    },
    async ({ order_id }) => {
      try {
        return okResult(await trackOrder(user, order_id));
      } catch (err) {
        return errResult(err);
      }
    }
  );

  server.registerTool(
    "cancel_order",
    {
      description: "Cancel an order if it is still in PLACED or ACCEPTED status.",
      inputSchema: {
        order_id: z.string().min(1).describe("Order ID to cancel"),
      },
    },
    async ({ order_id }) => {
      try {
        return okResult(await cancelOrder(user, order_id));
      } catch (err) {
        return errResult(err);
      }
    }
  );

  return server;
}
