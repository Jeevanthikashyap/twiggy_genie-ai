# Twiggy Genie Architecture

## System Overview

```mermaid
flowchart LR
  User["User / Web Browser"] --> UI["Genie Web App (Next.js)"]
  Ext["External MCP Client (Claude / Cursor / Inspector)"] --> MCP["/mcp Streamable HTTP (Bearer Auth)"]
  UI --> ChatAPI["/api/chat (Vercel AI SDK)"]
  UI --> RestAPI["/api/restaurants, /api/cart, /api/orders"]
  ChatAPI --> Commerce["Commerce & Guardrails Core (src/lib/commerce.ts)"]
  MCP --> Commerce
  RestAPI --> Commerce
  Commerce --> Guardrails["Code Guardrails (src/lib/guardrails.ts)"]
  Commerce --> DB["Neon Postgres (@neondatabase/serverless)"]
```

## Data Model
- `users`: profile, `diet` (`veg` | `jain` | `eggetarian` | `nonveg`), `allergens` (JSON), `budget`, `city`, `address`.
- `sessions`: bearer/cookie tokens with TTL mapped to `user_id` for strict per-user isolation.
- `restaurants`: 120 kitchens across 6 cities with `lat`/`lng`, `avg_prep_time_mins`, `delivery_fee`, and `is_open`.
- `dishes`: 3,000 dishes with `diet_type`, `jain_friendly`, `spice_level`, `allergens`, `price`, `prep_time_mins`.
- `carts` & `cart_items`: single-restaurant cart per user.
- `order_confirmations`: time-limited (5 min), single-use `confirmation_id` snapshots with `requires_high_value_ack` (>₹2,000).
- `orders`: `PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED` (or `CANCELLED`).

## Key Design Decisions & Trade-offs
1. **Why `confirmation_id` lives in code (`order_confirmations` table)**:
   Prompts alone cannot guarantee an LLM will never call `place_order` prematurely. Storing a cryptographically random, single-use, expiring `confirmation_id` in Neon Postgres created only by `preview_order` ensures `place_order` is impossible without a prior preview—even under prompt injection or model hallucination.
2. **Shared Commerce & Guardrail Layer**:
   Both the REST API, `/mcp` Streamable HTTP server, and `/api/chat` Genie agent call the exact same functions in `src/lib/commerce.ts` and `src/lib/guardrails.ts`, preventing drift between web UI and external MCP clients.
3. **Neon Postgres (`@neondatabase/serverless`)**:
   Uses Neon serverless Postgres over `DATABASE_URL` so the Next.js app, `/mcp` endpoint, and Genie agent share persistent state seamlessly across Vercel serverless invocations.
4. **Token-Efficient Multi-Turn Chat & Direct UI Actions**:
   `/api/chat` injects the live cart summary from Postgres and trims bulky `toolInvocations` from older turns to stay within Groq's 8,000 TPM free-tier limit, while the UI's `+` Add and `Yes, Confirm` buttons call `/api/cart` and `/api/orders/place` directly with zero LLM tokens.
