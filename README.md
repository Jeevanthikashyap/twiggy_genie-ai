# Twiggy Genie — AI Food Ordering & MCP Platform

**Live Demo:** [https://twiggy-genie-ai-phi.vercel.app/](https://twiggy-genie-ai-phi.vercel.app/)  
**MCP Endpoint:** `https://twiggy-genie-ai-phi.vercel.app/mcp`

Twiggy Genie lets users order food across 6 Indian cities from any MCP-compatible AI assistant (Claude Desktop, Cursor, MCP Inspector) or via Twiggy's own streaming Genie web agent.

## Tech Stack
- **Frontend & API**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS
- **Database**: Neon Postgres (`@neondatabase/serverless`)
- **AI Agent**: Vercel AI SDK (`ai`, `@ai-sdk/openai`, `@ai-sdk/google`) with Groq (`openai/gpt-oss-20b` default)
- **MCP Server**: `@modelcontextprotocol/sdk` (`WebStandardStreamableHTTPServerTransport`)

## Features Implemented
- **M1 Auth & Profile**: Email/password signup & login, per-user session isolation (fresh login on new visit), editable profile (`address`, `city`, `diet`: `veg` | `jain` | `eggetarian` | `nonveg`, `allergens`, `budget`), plus `POST /api/eval/token` for automated testing.
- **M2 Commerce API**: Search 120 restaurants & 3,000 dishes with cuisine, veg, price, rating, and distance+prep-time ETA filters; closed-restaurant enforcement; cart management; order lifecycle simulator (`PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED`).
- **M3 Streamable HTTP MCP Server (`/mcp`)**: Per-user bearer authentication exposing `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, and `cancel_order` with Zod schemas.
- **M4 Genie Web Agent & UI**: Streaming chat with rich restaurant/dish cards (`+` Add buttons), friendly progress pills, zero-result fallback for unlisted brands, smart cart with budget progress bar & one-click order confirmation, resizable split-pane slider, mobile cart drawer, and SSE live order tracker.
- **M5 Code-Enforced Guardrails**:
  - Allergen blocking (including synonym matching, e.g. `peanuts`/`groundnut`, `dairy`/`paneer`/`ghee`)
  - Diet hierarchy enforcement (`jain` < `veg` < `eggetarian` < `nonveg`)
  - High-value (>₹2,000) explicit confirmation gate
  - Prompt-injection sanitization on untrusted restaurant/dish descriptions
  - Unexpired, single-use `confirmation_id` required for `place_order`
- **M6 Evals & G1/G3**: Reproducible eval script (`npm run eval`), guardrail test suite (`npm test`), and SSE live order tracking (`/api/orders/[id]/stream`).

## Local Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure `.env`**:
   Copy `.env.example` to `.env`, set `DATABASE_URL` to a **Neon Postgres** connection string (`postgres://...`), and set one LLM API key (`GROQ_API_KEY`, `GEMINI_API_KEY`, or `OPENAI_API_KEY`).
   ```bash
   cp .env.example .env
   ```
3. **Seed the database** (120 restaurants, 3,000 dishes across 6 cities):
   ```bash
   npm run seed
   ```
4. **Run tests & evals**:
   ```bash
   npm test
   npm run eval
   ```
5. **Start the dev server**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) locally or visit the live deployment at [https://twiggy-genie-ai-phi.vercel.app/](https://twiggy-genie-ai-phi.vercel.app/).

## Test Logins
- **Veg + Peanut Allergy (Bengaluru)**: `veg@twiggy.in` / `password123`
- **Non-Veg (Mumbai)**: `nonveg@twiggy.in` / `password123`

## Getting an MCP Bearer Token (Live)
Use the eval token endpoint to mint a fresh user and bearer token:
```bash
curl -X POST https://twiggy-genie-ai-phi.vercel.app/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanuts"],"city":"Bengaluru","budget":500}'
```
Then connect your MCP client (e.g. MCP Inspector or Claude Desktop) to `https://twiggy-genie-ai-phi.vercel.app/mcp` with header:
`Authorization: Bearer <token>`

## Eval Results (Deterministic Baseline)
- **Intents run**: 25
- **Task success**: 25/25 (100%)
- **Constraint violations**: 0
- **Avg tool calls**: 3.04
- **Avg latency**: 43 ms

*(Run `npm run eval` with `GROQ_API_KEY` / `GEMINI_API_KEY` / `OPENAI_API_KEY` set in `.env` to benchmark live LLM tool-calling.)*

## AI Usage Log
- Built with AI coding assistance (Antigravity / Gemini) for scaffolding the Next.js App Router APIs, Neon Postgres schema, code-enforced guardrails, Streamable HTTP MCP server (`@modelcontextprotocol/sdk`), Vercel AI SDK agent, rich UI, and eval/test scripts.
- All guardrail invariants, confirmation-ID enforcement, and API contracts were verified via `npm test` and `npm run build`.
