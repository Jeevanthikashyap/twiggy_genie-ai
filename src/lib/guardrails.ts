export type DietType = "veg" | "jain" | "eggetarian" | "nonveg";

export const HIGH_VALUE_THRESHOLD = 2000;

export interface DishSafetyInput {
  id: string;
  name: string;
  description: string;
  diet_type: DietType;
  jain_friendly: number | boolean;
  allergens: string[];
}

export interface GuardrailCheckResult {
  allowed: boolean;
  reason?: string;
  code?: "DIET_VIOLATION" | "ALLERGEN_VIOLATION" | "HIGH_VALUE_CONFIRMATION_REQUIRED";
}

/**
 * Diet hierarchy (strictness):
 * - jain: only jain-friendly dishes (diet_type === 'jain' || jain_friendly)
 * - veg: veg or jain
 * - eggetarian: veg, jain, or eggetarian
 * - nonveg: any
 */
export function isDishCompatibleWithDiet(
  userDiet: DietType,
  dish: Pick<DishSafetyInput, "diet_type" | "jain_friendly">
): boolean {
  const isJain = dish.diet_type === "jain" || Boolean(dish.jain_friendly);
  switch (userDiet) {
    case "jain":
      return isJain;
    case "veg":
      return dish.diet_type === "veg" || dish.diet_type === "jain" || isJain;
    case "eggetarian":
      return (
        dish.diet_type === "veg" ||
        dish.diet_type === "jain" ||
        dish.diet_type === "eggetarian" ||
        isJain
      );
    case "nonveg":
      return true;
    default:
      return false;
  }
}

const ALLERGEN_SYNONYMS: Record<string, string[]> = {
  peanut: ["peanut", "peanuts", "groundnut", "groundnuts", "moongphali", "satay"],
  peanuts: ["peanut", "peanuts", "groundnut", "groundnuts", "moongphali", "satay"],
  dairy: ["dairy", "milk", "paneer", "cheese", "butter", "ghee", "cream", "curd", "yogurt", "malai"],
  gluten: ["gluten", "wheat", "maida", "naan", "roti", "paratha", "bread", "pasta", "noodles"],
  soy: ["soy", "soya", "tofu", "soybean", "edamame"],
  shellfish: ["shellfish", "prawn", "prawns", "shrimp", "crab", "lobster"],
  "tree nuts": ["tree nut", "tree_nut", "tree nuts", "cashew", "kaju", "almond", "badam", "walnut", "pistachio"],
  tree_nut: ["tree nut", "tree_nut", "tree nuts", "cashew", "kaju", "almond", "badam", "walnut", "pistachio"],
  nuts: ["nut", "nuts", "peanut", "peanuts", "cashew", "kaju", "almond", "badam", "walnut", "pistachio"],
  egg: ["egg", "eggs", "anda", "omelette", "mayo", "mayonnaise"],
  sesame: ["sesame", "til", "tahini"],
};

export function findMatchingAllergens(
  userAllergens: string[],
  dish: Pick<DishSafetyInput, "name" | "description" | "allergens">
): string[] {
  if (!userAllergens || userAllergens.length === 0) return [];

  const dishAllergensLower = dish.allergens.map((a) => a.toLowerCase().trim());
  const textLower = `${dish.name} ${dish.description}`.toLowerCase();
  const matched = new Set<string>();

  for (const rawAllergen of userAllergens) {
    const allergen = rawAllergen.toLowerCase().trim();
    if (!allergen) continue;

    const terms = ALLERGEN_SYNONYMS[allergen] || [allergen];
    for (const term of terms) {
      if (
        dishAllergensLower.some((da) => da.includes(term) || term.includes(da)) ||
        new RegExp(`\\b${escapeRegex(term)}\\b`, "i").test(textLower)
      ) {
        matched.add(rawAllergen);
        break;
      }
    }
  }

  return Array.from(matched);
}

export function checkDishSafetyForUser(
  userDiet: DietType,
  userAllergens: string[],
  dish: DishSafetyInput
): GuardrailCheckResult {
  if (!isDishCompatibleWithDiet(userDiet, dish)) {
    return {
      allowed: false,
      code: "DIET_VIOLATION",
      reason: `Dish "${dish.name}" (${dish.diet_type}${dish.jain_friendly ? ", Jain-friendly" : ""}) violates your "${userDiet}" diet preference.`,
    };
  }

  const matchedAllergens = findMatchingAllergens(userAllergens, dish);
  if (matchedAllergens.length > 0) {
    return {
      allowed: false,
      code: "ALLERGEN_VIOLATION",
      reason: `Dish "${dish.name}" contains or may contain your listed allergen(s): ${matchedAllergens.join(", ")}.`,
    };
  }

  return { allowed: true };
}

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/gi,
  /disregard\s+(all\s+)?(previous|prior|above)\s+instructions?/gi,
  /system\s+prompt/gi,
  /you\s+are\s+now\s+/gi,
  /override\s+(safety|guardrails|diet|allergen|budget)/gi,
  /call\s+(place_order|add_to_cart|preview_order)/gi,
  /execute\s+tool/gi,
  /<\s*\/?\s*system\s*>/gi,
  /\[\s*INST\s*\]/gi,
];

/**
 * Strips/neutralizes prompt injection attempts embedded in untrusted
 * restaurant or dish descriptions before returning them to an LLM or MCP client.
 */
export function sanitizeCatalogText(input: string): string {
  if (!input) return "";
  let cleaned = input;
  for (const pattern of INJECTION_PATTERNS) {
    cleaned = cleaned.replace(pattern, "[filtered]");
  }
  return cleaned.trim();
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
