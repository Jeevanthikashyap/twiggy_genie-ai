"use client";

import React from "react";

export function FoodAvatar({
  size = "md",
}: {
  name?: string;
  cuisine?: string;
  size?: "sm" | "md" | "lg";
}) {
  const sizeClass =
    size === "sm"
      ? "w-9 h-9 p-1.5"
      : size === "lg"
      ? "w-14 h-14 p-2"
      : "w-11 h-11 p-1.5";

  return (
    <div
      className={`${sizeClass} rounded-full bg-[#FFF7EF] border border-[#EAE3DA] flex items-center justify-center shrink-0 shadow-sm`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full"
      >
        {/* Steam */}
        <path
          d="M23 18C21 15 24 12 22 9"
          stroke="#4A2E20"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M30 16C28 13 31 10 29 7"
          stroke="#4A2E20"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        {/* Chopsticks */}
        <path
          d="M36 22L56 10"
          stroke="#4A2E20"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M38 26L58 17"
          stroke="#4A2E20"
          strokeWidth="3"
          strokeLinecap="round"
        />
        {/* Noodles & toppings */}
        <path
          d="M14 34C14 25 22 20 32 20C42 20 50 25 50 34"
          fill="#F9C74F"
          stroke="#4A2E20"
          strokeWidth="2.5"
        />
        <circle cx="24" cy="30" r="5" fill="#FFFDF9" stroke="#4A2E20" strokeWidth="2" />
        <path
          d="M24 28.5C25 28.5 25.5 29.5 25 30.5C24.5 31.5 23 31 23 30"
          stroke="#EE7248"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <circle cx="40" cy="30" r="4.5" fill="#7A422B" stroke="#4A2E20" strokeWidth="2" />
        {/* Bowl */}
        <path
          d="M10 34H54C54 46 44 53 32 53C20 53 10 46 10 34Z"
          fill="#EE7248"
          stroke="#4A2E20"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {/* Bowl base */}
        <rect
          x="22"
          y="52"
          width="20"
          height="5"
          rx="2"
          fill="#D45A32"
          stroke="#4A2E20"
          strokeWidth="2.5"
        />
      </svg>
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
