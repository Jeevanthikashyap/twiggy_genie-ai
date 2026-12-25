"use client";

import React from "react";

const FOOD_VISUALS: Array<{ match: RegExp; emoji: string; bg: string }> = [
  { match: /biryani|pulao|rice/i, emoji: "🍚", bg: "from-amber-100 to-orange-100" },
  { match: /dosa|idli|vada|upma|uttapam|south indian/i, emoji: "🥞", bg: "from-yellow-100 to-amber-100" },
  { match: /paneer|tikka|masala|curry|dal|korma|north indian/i, emoji: "🍛", bg: "from-orange-100 to-rose-100" },
  { match: /chaat|samosa|kachori|pav|street/i, emoji: "🥟", bg: "from-amber-100 to-yellow-100" },
  { match: /noodle|manchurian|fried rice|momos|chinese/i, emoji: "🍜", bg: "from-rose-100 to-orange-100" },
  { match: /pizza|pasta|italian/i, emoji: "🍕", bg: "from-red-100 to-amber-100" },
  { match: /burger|sandwich|wrap|roll/i, emoji: "🍔", bg: "from-amber-100 to-orange-100" },
  { match: /chicken|mutton|fish|prawn|kebab|tandoor/i, emoji: "🍗", bg: "from-rose-100 to-amber-100" },
  { match: /gulab|jamun|kheer|halwa|cake|ice|dessert|sweet/i, emoji: "🍮", bg: "from-pink-100 to-amber-100" },
  { match: /chai|coffee|lassi|shake|juice|beverage/i, emoji: "🥤", bg: "from-sky-100 to-teal-100" },
];

export function getFoodVisual(name?: string, cuisine?: string) {
  const text = `${name || ""} ${cuisine || ""}`;
  for (const v of FOOD_VISUALS) {
    if (v.match.test(text)) return v;
  }
  return { emoji: "🍽️", bg: "from-orange-50 to-amber-100" };
}

export function FoodAvatar({
  name,
  cuisine,
  size = "md",
}: {
  name?: string;
  cuisine?: string;
  size?: "sm" | "md" | "lg";
}) {
  const visual = getFoodVisual(name, cuisine);
  const sizeClass =
    size === "sm"
      ? "w-9 h-9 text-base"
      : size === "lg"
      ? "w-14 h-14 text-2xl"
      : "w-11 h-11 text-xl";

  return (
    <div
      className={`${sizeClass} rounded-full bg-gradient-to-br ${visual.bg} border border-[#EAE3DA] flex items-center justify-center shrink-0 shadow-sm`}
      aria-hidden="true"
    >
      <span>{visual.emoji}</span>
    </div>
  );
}

export function VegMarker({ dietType }: { dietType?: string }) {
  const isVeg = dietType === "veg" || dietType === "jain";
  const isEgg = dietType === "eggetarian";
  const borderColor = isVeg
    ? "border-emerald-600"
    : isEgg
    ? "border-amber-500"
    : "border-rose-600";
  const dotColor = isVeg
    ? "bg-emerald-600"
    : isEgg
    ? "bg-amber-500"
    : "bg-rose-600";

  return (
    <span
      title={dietType || "veg"}
      className={`inline-flex items-center justify-center w-3.5 h-3.5 rounded-[3px] border ${borderColor} bg-white shrink-0`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
    </span>
  );
}
