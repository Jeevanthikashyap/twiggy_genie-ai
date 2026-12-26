import { streamText, type Message } from "ai";
import { getUserFromRequest } from "@/lib/auth";
import { buildGenieSystemPrompt, createGenieTools, resolveLlmModel } from "@/lib/agent";
import { viewCart } from "@/lib/commerce";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) {
    return jsonError("Unauthorized", 401);
  }

  const llm = resolveLlmModel();
  if (!llm) {
    return jsonError(
      "No LLM API key configured. Set GEMINI_API_KEY, OPENAI_API_KEY, or GROQ_API_KEY in .env.",
      400,
      "MISSING_LLM_KEY"
    );
  }

  const { messages, mealPeriod } = await req.json();

  // Keep only the most recent 6 messages and strip bulky toolInvocations from all
  // prior turns so every request stays well within Groq's 8,000 TPM free-tier limit.
  const recentMessages: Message[] = Array.isArray(messages)
    ? (messages as Message[]).slice(-6).map((msg, idx, arr) => {
        if (idx < arr.length - 1 && msg.toolInvocations) {
          return {
            ...msg,
            toolInvocations: undefined,
          };
        }
        return msg;
      })
    : [];

  let liveCartSummary = "Cart is currently empty.";
  try {
    const cart = await viewCart(user);
    if (cart.items.length > 0 && cart.restaurant) {
      const itemList = cart.items
        .map((i) => `- ${i.quantity}x ${i.name} (dish_id=${i.dish_id}, ₹${i.line_total})`)
        .join("\n");
      liveCartSummary = `Restaurant: ${cart.restaurant.name}\n${itemList}\nSubtotal: ₹${cart.subtotal}, Delivery: ₹${cart.delivery_fee}, Total: ₹${cart.total_amount}`;
    }
  } catch {
    // ignore cart summary lookup error
  }

  const result = streamText({
    model: llm.model,
    system: buildGenieSystemPrompt(
      user,
      liveCartSummary,
      typeof mealPeriod === "string" ? mealPeriod : undefined
    ),
    messages: recentMessages,
    tools: createGenieTools(user),
    maxSteps: 5,
    maxRetries: 3,
  });

  return result.toDataStreamResponse({
    getErrorMessage: (err) => {
      console.error("[/api/chat stream error]", err);
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes("rate limit") || msg.includes("429")) {
        return "Genie is cooling down for a few seconds due to API rate limits. Please tap Retry.";
      }
      return msg || "Sorry, I hit a temporary issue. Please tap Retry.";
    },
  });
}
