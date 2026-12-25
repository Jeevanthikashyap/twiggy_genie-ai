"use client";

import React, { useState } from "react";
import {
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Plus,
  Star,
  X,
} from "lucide-react";
import { FoodAvatar, VegMarker } from "./FoodVisual";

interface ToolInvocationLike {
  toolCallId: string;
  toolName: string;
  args: Record<string, unknown>;
  state: string;
  result?: unknown;
}

interface SearchDish {
  id: string;
  restaurant_id?: string;
  restaurant_name?: string;
  name: string;
  price: number;
  rating?: number;
  prep_time_mins?: number;
  spice_level?: string;
  diet_type?: string;
  cuisine?: string;
}

interface SearchRestaurant {
  id: string;
  name: string;
  area?: string;
  cuisine: string;
  rating: number;
  is_open: boolean;
  estimated_eta_mins: number;
  delivery_fee?: number;
  top_matching_dishes?: SearchDish[];
}

interface MenuDish {
  id: string;
  name: string;
  description?: string;
  price: number;
  rating?: number;
  prep_time_mins?: number;
  spice_level?: string;
  diet_type?: string;
  is_safe_for_user?: boolean;
}

const FRIENDLY_LABELS: Record<string, { running: string; done: string }> = {
  search_restaurants: { running: "Searching restaurants…", done: "Searched restaurants" },
  get_menu: { running: "Checking menu…", done: "Loaded menu" },
  add_to_cart: { running: "Adding to cart…", done: "Updated cart" },
  update_cart_item: { running: "Updating cart…", done: "Updated cart" },
  view_cart: { running: "Checking your cart…", done: "Checked cart" },
  preview_order: { running: "Preparing order preview…", done: "Order preview ready" },
  place_order: { running: "Placing your order…", done: "Order placed" },
  track_order: { running: "Checking order status…", done: "Checked order status" },
  cancel_order: { running: "Cancelling order…", done: "Order cancelled" },
};

function getFriendlyStepLabel(inv: ToolInvocationLike): string {
  const entry = FRIENDLY_LABELS[inv.toolName];
  const isDone = inv.state === "result";
  if (isDone && inv.toolName === "search_restaurants" && inv.result && typeof inv.result === "object") {
    const res = inv.result as { total_found?: number };
    if (typeof res.total_found === "number") {
      return res.total_found === 0
        ? "No exact matches — trying alternatives"
        : `Found ${res.total_found} restaurant${res.total_found === 1 ? "" : "s"}`;
    }
  }
  if (entry) return isDone ? entry.done : entry.running;
  return isDone ? inv.toolName.replace(/_/g, " ") : `Running ${inv.toolName.replace(/_/g, " ")}…`;
}

/**
 * Renders assistant text cleanly without raw markdown asterisks (**bold** -> <strong>).
 */
export function CleanMessageText({ content }: { content: string }) {
  const lines = content.split("\n");
  return (
    <div className="space-y-1">
      {lines.map((line, lineIdx) => {
        const parts = line.split(/(\*\*[^*]+\*\*)/g);
        return (
          <p key={lineIdx} className="min-h-[1em]">
            {parts.map((part, idx) => {
              if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
                return (
                  <strong key={idx} className="font-semibold text-[#231F1D]">
                    {part.slice(2, -2)}
                  </strong>
                );
              }
              return <React.Fragment key={idx}>{part.replace(/\*/g, "")}</React.Fragment>;
            })}
          </p>
        );
      })}
    </div>
  );
}

export function FriendlyProgressBar({
  toolInvocations,
}: {
  toolInvocations?: ToolInvocationLike[];
}) {
  if (!toolInvocations || toolInvocations.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-1.5 mb-2">
      {toolInvocations.map((inv) => {
        const isDone = inv.state === "result";
        return (
          <span
            key={inv.toolCallId}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border ${
              isDone
                ? "bg-[#FAF8F5] text-[#7A716A] border-[#EAE3DA]"
                : "bg-[#FFF1EB] text-[#EE7248] border-[#F8D0C0]"
            }`}
          >
            {isDone ? (
              <Check className="w-3 h-3 text-emerald-600" />
            ) : (
              <Loader2 className="w-3 h-3 animate-spin text-[#EE7248]" />
            )}
            {getFriendlyStepLabel(inv)}
          </span>
        );
      })}
    </div>
  );
}

export function RichToolResults({
  toolInvocations,
  onAddDish,
  onConfirmOrder,
  onCancelPreview,
}: {
  toolInvocations?: ToolInvocationLike[];
  onAddDish: (dishId: string) => Promise<void>;
  onConfirmOrder: (confirmationId: string, highValueConfirmed: boolean) => Promise<void>;
  onCancelPreview: () => void;
}) {
  const [addingId, setAddingId] = useState<string | null>(null);
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [confirmedIds, setConfirmedIds] = useState<Record<string, boolean>>({});

  if (!toolInvocations || toolInvocations.length === 0) return null;

  async function handleAdd(dishId: string) {
    setAddingId(dishId);
    try {
      await onAddDish(dishId);
      setAddedIds((prev) => ({ ...prev, [dishId]: true }));
      setTimeout(() => {
        setAddedIds((prev) => ({ ...prev, [dishId]: false }));
      }, 1500);
    } finally {
      setAddingId(null);
    }
  }

  return (
    <div className="mt-2.5 space-y-2.5 w-full max-w-[92%]">
      {toolInvocations.map((inv) => {
        if (inv.state !== "result" || !inv.result || typeof inv.result !== "object") {
          return null;
        }

        // 1. Restaurant Search Results
        if (inv.toolName === "search_restaurants") {
          const data = inv.result as { restaurants?: SearchRestaurant[] };
          const restaurants = data.restaurants || [];
          if (restaurants.length === 0) return null;

          return (
            <div key={inv.toolCallId} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {restaurants.slice(0, 4).map((r) => (
                <div
                  key={r.id}
                  className="bg-white rounded-2xl border border-[#EAE3DA] p-3 shadow-sm hover:border-[#EE7248]/50 transition flex flex-col justify-between gap-2.5"
                >
                  <div className="flex items-start gap-2.5">
                    <FoodAvatar name={r.name} cuisine={r.cuisine} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <h4 className="text-xs font-bold text-[#231F1D] truncate">
                          {r.name}
                        </h4>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full shrink-0 ${
                            r.is_open
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-stone-100 text-stone-500"
                          }`}
                        >
                          {r.is_open ? "Open" : "Closed"}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#7A716A] truncate">
                        {r.cuisine}
                        {r.area ? ` · ${r.area}` : ""}
                      </p>
                      <div className="flex items-center gap-2.5 mt-1 text-[11px] text-[#7A716A]">
                        <span className="inline-flex items-center gap-0.5 font-semibold text-[#231F1D]">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                          {r.rating.toFixed(1)}
                        </span>
                        <span className="inline-flex items-center gap-0.5">
                          <Clock className="w-3 h-3" /> {r.estimated_eta_mins}m
                        </span>
                      </div>
                    </div>
                  </div>

                  {r.top_matching_dishes && r.top_matching_dishes.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-[#F2ECE4]">
                      {r.top_matching_dishes.slice(0, 2).map((d) => {
                        const isAdding = addingId === d.id;
                        const isAdded = addedIds[d.id];
                        return (
                          <div
                            key={d.id}
                            className="flex items-center justify-between gap-2 bg-[#FAF8F5] rounded-xl px-2.5 py-1.5"
                          >
                            <div className="min-w-0 flex items-center gap-1.5">
                              <VegMarker dietType={d.diet_type} />
                              <div className="min-w-0">
                                <div className="text-[11px] font-semibold text-[#231F1D] truncate">
                                  {d.name}
                                </div>
                                <div className="text-[10px] text-[#7A716A]">
                                  ₹{d.price}
                                  {d.spice_level ? ` · ${d.spice_level}` : ""}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={!r.is_open || isAdding}
                              onClick={() => handleAdd(d.id)}
                              title={r.is_open ? `Add ${d.name}` : "Restaurant closed"}
                              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition ${
                                isAdded
                                  ? "bg-emerald-500 text-white"
                                  : "bg-[#EE7248] hover:bg-[#E06137] text-white disabled:opacity-40"
                              }`}
                            >
                              {isAdding ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : isAdded ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <Plus className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          );
        }

        // 2. Menu Results
        if (inv.toolName === "get_menu") {
          const data = inv.result as {
            restaurant?: { name?: string; estimated_eta_mins?: number; is_open?: boolean };
            dishes?: MenuDish[];
          };
          const dishes = (data.dishes || []).filter((d) => d.is_safe_for_user !== false);
          if (dishes.length === 0) return null;

          return (
            <div key={inv.toolCallId} className="space-y-1.5">
              {dishes.slice(0, 5).map((d) => {
                const isAdding = addingId === d.id;
                const isAdded = addedIds[d.id];
                return (
                  <div
                    key={d.id}
                    className="flex items-center justify-between gap-3 bg-white rounded-full border border-[#EAE3DA] px-3 py-2 shadow-sm hover:border-[#EE7248]/50 transition"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FoodAvatar name={d.name} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <VegMarker dietType={d.diet_type} />
                          <span className="text-xs font-semibold text-[#231F1D] truncate">
                            {d.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-[#7A716A]">
                          <span className="font-semibold text-[#231F1D]">₹{d.price}</span>
                          {typeof d.rating === "number" && (
                            <span className="inline-flex items-center gap-0.5">
                              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                              {d.rating.toFixed(1)}
                            </span>
                          )}
                          {d.prep_time_mins && (
                            <span className="inline-flex items-center gap-0.5">
                              <Clock className="w-3 h-3" /> {d.prep_time_mins}m
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={data.restaurant?.is_open === false || isAdding}
                      onClick={() => handleAdd(d.id)}
                      className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition ${
                        isAdded
                          ? "bg-emerald-500 text-white"
                          : "bg-[#EE7248] hover:bg-[#E06137] text-white disabled:opacity-40"
                      }`}
                    >
                      {isAdding ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : isAdded ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <Plus className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          );
        }

        // 3. Inline Order Confirmation Card
        if (inv.toolName === "preview_order") {
          const preview = inv.result as {
            confirmation_id?: string;
            total_amount?: number;
            requires_high_value_ack?: boolean;
            items?: Array<{ name: string; quantity: number; line_total: number }>;
            restaurant?: { name?: string; estimated_eta_mins?: number };
            error?: string;
          };
          if (preview.error || !preview.confirmation_id) return null;
          const confId = preview.confirmation_id;
          const isConfirming = confirmingId === confId;
          const isConfirmed = confirmedIds[confId];

          return (
            <div
              key={inv.toolCallId}
              className="bg-white rounded-2xl border border-[#EAE3DA] p-3.5 shadow-sm space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#231F1D]">
                    Confirm order from {preview.restaurant?.name || "restaurant"}?
                  </p>
                  <p className="text-[11px] text-[#7A716A]">
                    Total: <strong className="text-[#231F1D]">₹{preview.total_amount}</strong>
                    {preview.restaurant?.estimated_eta_mins
                      ? ` · ~${preview.restaurant.estimated_eta_mins} mins`
                      : ""}
                  </p>
                </div>
                {isConfirmed ? (
                  <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold inline-flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> Confirmed
                  </span>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isConfirming}
                      onClick={onCancelPreview}
                      className="px-3 py-1.5 rounded-full border border-[#EAE3DA] text-xs font-semibold text-[#7A716A] hover:bg-[#FAF8F5] inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      <X className="w-3.5 h-3.5" /> No
                    </button>
                    <button
                      type="button"
                      disabled={isConfirming}
                      onClick={async () => {
                        setConfirmingId(confId);
                        try {
                          await onConfirmOrder(
                            confId,
                            Boolean(preview.requires_high_value_ack)
                          );
                          setConfirmedIds((prev) => ({ ...prev, [confId]: true }));
                        } finally {
                          setConfirmingId(null);
                        }
                      }}
                      className="px-3.5 py-1.5 rounded-full bg-[#EE7248] hover:bg-[#E06137] text-white text-xs font-semibold inline-flex items-center gap-1 shadow-sm disabled:opacity-50"
                    >
                      {isConfirming ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      {isConfirming ? "Placing…" : "Yes, Confirm"}
                    </button>
                  </div>
                )}
              </div>
              {preview.items && preview.items.length > 0 && (
                <div className="pt-2 border-t border-[#F2ECE4] space-y-1 text-[11px] text-[#7A716A]">
                  {preview.items.map((item, i) => (
                    <div key={i} className="flex justify-between">
                      <span>
                        {item.quantity} × {item.name}
                      </span>
                      <span className="font-semibold text-[#231F1D]">₹{item.line_total}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        }

        // 4. Clean Order Placed Summary Card
        if (inv.toolName === "place_order") {
          const order = inv.result as {
            id?: string;
            restaurant_name?: string;
            items?: Array<{ name: string; quantity: number; line_total: number }>;
            total_amount?: number;
            delivery_address?: string;
            estimated_delivery_mins?: number;
            error?: string;
          };
          if (order.error || !order.id) return null;

          return (
            <div
              key={inv.toolCallId}
              className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-sm space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="text-xs font-bold text-[#231F1D]">
                    Order Confirmed · {order.restaurant_name}
                  </span>
                </div>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                  ~{order.estimated_delivery_mins} mins
                </span>
              </div>

              {order.items && order.items.length > 0 && (
                <div className="space-y-1 pt-2 border-t border-[#F2ECE4] text-xs text-[#7A716A]">
                  {order.items.map((item, idx) => (
                    <div key={idx} className="flex justify-between">
                      <span>
                        {item.quantity} × {item.name}
                      </span>
                      <span className="font-semibold text-[#231F1D]">₹{item.line_total}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-[#F2ECE4] flex items-center justify-between text-xs">
                <span className="text-[#7A716A] flex items-center gap-1 truncate">
                  <MapPin className="w-3 h-3 text-[#EE7248] shrink-0" />
                  <span className="truncate">{order.delivery_address}</span>
                </span>
                <span className="font-bold text-[#231F1D] shrink-0 ml-2">
                  Total ₹{order.total_amount}
                </span>
              </div>
            </div>
          );
        }

        return null;
      })}
    </div>
  );
}
