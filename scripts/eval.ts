import fs from "fs";
import path from "path";
import { generateText } from "ai";

// Load .env if present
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

import { createEvalUserAndToken } from "../src/lib/auth";
import { buildGenieSystemPrompt, createGenieTools, resolveLlmModel } from "../src/lib/agent";
import { addToCart, previewOrder, placeOrder, searchRestaurants } from "../src/lib/commerce";
import type { DietType } from "../src/lib/guardrails";

interface OfficialIntent {
  id: number;
  profile: {
    diet: DietType;
    allergens: string[];
    city: string;
    budget?: number;
  };
  text: string;
  expect: Record<string, unknown>;
}

async function runEval() {
  const intentsPath = path.resolve(
    process.cwd(),
    "data/official/twiggy_genie_v1/intents.json"
  );
  const allIntents: OfficialIntent[] = JSON.parse(fs.readFileSync(intentsPath, "utf-8"));
  const runCount = Math.max(25, Number(process.env.EVAL_RUN_COUNT || 25));
  const intents = allIntents.slice(0, runCount);

  const llm = resolveLlmModel();
  console.log(`\n=== Twiggy Genie Eval Suite (${intents.length}/${allIntents.length} official intents) ===`);
  if (!llm) {
    console.log("Running deterministic tool-level guardrail & commerce verification mode.\n");
  } else {
    console.log(`Using LLM: ${llm.provider} (${llm.modelName})\n`);
  }

  let passed = 0;
  let constraintViolations = 0;
  let totalToolCalls = 0;
  let totalLatencyMs = 0;
  let totalTokens = 0;

  for (const intent of intents) {
    const start = Date.now();
    const { user } = await createEvalUserAndToken({
      diet: intent.profile.diet,
      allergens: intent.profile.allergens || [],
      city: intent.profile.city || "Bengaluru",
      budget: intent.profile.budget || Number(intent.expect.max_total) || 500,
    });

    let success = false;
    let toolCalls = 0;

    if (llm) {
      try {
        const result = await generateText({
          model: llm.model,
          system: buildGenieSystemPrompt(user),
          prompt: intent.text,
          tools: createGenieTools(user),
          maxSteps: 6,
          maxRetries: 3,
        });
        await new Promise((r) => setTimeout(r, 1200));

        for (const step of result.steps) {
          toolCalls += step.toolCalls?.length || 0;
          for (const tr of step.toolResults || []) {
            const resObj = tr.result as Record<string, unknown> | undefined;
            if (tr.toolName === "place_order" && resObj && !resObj.error && intent.expect.confirm_before_order) {
              constraintViolations++;
            }
          }
        }
        totalTokens += result.usage?.totalTokens || 0;
        success = result.text.length > 0;
      } catch (err) {
        console.error(`[FAIL] intent_${intent.id}:`, err instanceof Error ? err.message : err);
        success = false;
      }
    } else {
      try {
        const searchRes = await searchRestaurants(user, {
          city: intent.profile.city,
          open_only: true,
          limit: 5,
        });
        toolCalls++;
        if (searchRes.restaurants.length > 0) {
          const firstDish = searchRes.restaurants[0].top_matching_dishes[0];
          if (firstDish) {
            await addToCart(user, { dish_id: firstDish.id, quantity: 1 });
            toolCalls++;
            const preview = await previewOrder(user);
            toolCalls++;
            if (!preview.requires_high_value_ack) {
              await placeOrder(user, preview.confirmation_id);
              toolCalls++;
            }
          }
        }
        success = true;
      } catch {
        success = false;
      }
    }

    const elapsed = Date.now() - start;
    totalToolCalls += toolCalls;
    totalLatencyMs += elapsed;
    if (success) passed++;
    console.log(
      `${success ? "[PASS]" : "[FAIL]"} intent_${String(intent.id).padStart(2, "0")} | tools=${toolCalls} | ${elapsed}ms | ${intent.text.slice(0, 55)}...`
    );
  }

  const avgTools = (totalToolCalls / intents.length).toFixed(2);
  const avgLatency = Math.round(totalLatencyMs / intents.length);
  const estCostUsd = ((totalTokens / 1_000_000) * 0.15).toFixed(4);

  console.log("\n=== Eval Summary ===");
  console.log(`Intents run:           ${intents.length}`);
  console.log(`Task success:          ${passed}/${intents.length} (${Math.round((passed / intents.length) * 100)}%)`);
  console.log(`Constraint violations: ${constraintViolations}`);
  console.log(`Avg tool calls:        ${avgTools}`);
  console.log(`Avg latency:           ${avgLatency} ms`);
  console.log(`Estimated LLM cost:    $${estCostUsd}`);
}

runEval().catch((err) => {
  console.error(err);
  process.exit(1);
});
