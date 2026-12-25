"use client";

import React from "react";
import {
  AlertTriangle,
  Clock,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { FoodAvatar, VegMarker } from "./FoodVisual";

export interface CartItem {
  cart_item_id: string;
  dish_id: string;
  name: string;
  price: number;
  quantity: number;
  line_total: number;
  diet_type: string;
  spice_level: string;
  allergens: string[];
}

export interface CartData {
  restaurant: {
    id: string;
    name: string;
    is_open: boolean;
    delivery_fee: number;
    estimated_eta_mins: number;
  } | null;
  items: CartItem[];
  item_count: number;
  subtotal: number;
  delivery_fee: number;
  total_amount: number;
  user_budget: number;
  within_budget: boolean;
  exceeds_high_value_threshold: boolean;
}

export function SmartCart({
  cart,
  onUpdateQty,
  onClearCart,
  onConfirmOrder,
}: {
  cart: CartData | null;
  onUpdateQty: (dishId: string, qty: number) => Promise<void>;
  onClearCart: () => Promise<void>;
  onConfirmOrder: () => void;
}) {
  const budget = cart?.user_budget || 500;
  const total = cart?.total_amount || 0;
  const budgetPct = Math.min(100, Math.round((total / Math.max(1, budget)) * 100));
  const overBudget = total > budget;

  return (
    <div className="space-y-3">
      {/* YOUR CART Card */}
      <div className="bg-white rounded-3xl border border-[#EAE3DA] shadow-sm p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#231F1D] flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-[#EE7248]" /> Your Cart
          </h2>
          {cart && cart.items.length > 0 && (
            <button
              type="button"
              onClick={onClearCart}
              className="text-xs text-[#7A716A] hover:text-rose-600 flex items-center gap-1 transition"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear
            </button>
          )}
        </div>

        {!cart || cart.items.length === 0 ? (
          <div className="py-8 text-center">
            <div className="w-12 h-12 rounded-full border-2 border-dashed border-[#DFD6CB] flex items-center justify-center mx-auto mb-2 text-[#EE7248]">
              <Plus className="w-5 h-5" />
            </div>
            <p className="text-xs font-medium text-[#7A716A]">
              Your cart is empty
            </p>
            <p className="text-[11px] text-[#9B9189] mt-0.5">
              Tap + on any dish in chat or ask Genie
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {cart.restaurant && (
              <div className="flex items-center justify-between text-xs bg-[#FAF8F5] px-3 py-2 rounded-2xl border border-[#EAE3DA]">
                <span className="font-semibold text-[#231F1D] truncate">
                  {cart.restaurant.name}
                </span>
                <span className="text-[#7A716A] flex items-center gap-1 shrink-0">
                  <Clock className="w-3 h-3 text-[#EE7248]" /> ~
                  {cart.restaurant.estimated_eta_mins}m
                </span>
              </div>
            )}

            {/* Item list with circular avatars & quantity buttons */}
            <div className="space-y-2.5 max-h-56 overflow-y-auto pr-0.5">
              {cart.items.map((item) => (
                <div
                  key={item.dish_id}
                  className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#F2ECE4] last:border-b-0 last:pb-0"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FoodAvatar name={item.name} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <VegMarker dietType={item.diet_type} />
                        <span className="text-xs font-semibold text-[#231F1D] truncate">
                          {item.name}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#7A716A]">
                        ₹{item.price} each
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="flex items-center bg-[#FAF8F5] border border-[#EAE3DA] rounded-full px-1 py-0.5">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.dish_id, item.quantity - 1)}
                        className="w-5 h-5 rounded-full flex items-center justify-center hover:bg-white text-[#231F1D]"
                        aria-label={`Decrease ${item.name}`}
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-5 text-center text-xs font-semibold text-[#231F1D]">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.dish_id, item.quantity + 1)}
                        className="w-5 h-5 rounded-full flex items-center justify-center hover:bg-white text-[#231F1D]"
                        aria-label={`Increase ${item.name}`}
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <span className="w-12 text-right text-xs font-bold text-[#231F1D]">
                      ₹{item.line_total}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Budget Progress Bar */}
            <div className="pt-2 border-t border-[#F2ECE4]">
              <div className="flex items-center justify-between text-[11px] mb-1.5">
                <span className="text-[#7A716A] font-medium">
                  Budget (₹{budget})
                </span>
                <span
                  className={`font-semibold ${
                    overBudget ? "text-rose-600" : "text-emerald-700"
                  }`}
                >
                  {overBudget
                    ? `₹${total - budget} over budget`
                    : `₹${budget - total} left`}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#F2ECE4] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    overBudget
                      ? "bg-rose-500"
                      : budgetPct > 85
                      ? "bg-amber-500"
                      : "bg-[#EE7248]"
                  }`}
                  style={{ width: `${budgetPct}%` }}
                />
              </div>
            </div>

            {cart.exceeds_high_value_threshold && (
              <div className="p-2.5 rounded-2xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Order exceeds ₹2,000 — explicit confirmation required.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Coral-Orange CHECKOUT Card (inspired by reference image) */}
      {cart && cart.items.length > 0 && (
        <div className="rounded-3xl bg-[#EE7248] text-white p-4 shadow-md space-y-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-white/85">
            Checkout
          </div>

          <div className="space-y-1 text-xs text-white/90">
            <div className="flex justify-between">
              <span>Items ({cart.item_count})</span>
              <span>₹{cart.subtotal}</span>
            </div>
            <div className="flex justify-between">
              <span>Delivery Fee</span>
              <span>₹{cart.delivery_fee}</span>
            </div>
          </div>

          <div className="pt-2.5 border-t border-white/25 flex items-center justify-between gap-3">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-white/80">
                Total
              </div>
              <div className="text-lg font-bold leading-tight">
                ₹{cart.total_amount}
              </div>
            </div>
            <button
              type="button"
              onClick={onConfirmOrder}
              className="px-5 py-2.5 rounded-full bg-white text-[#EE7248] hover:bg-[#FAF8F5] text-xs font-bold uppercase tracking-wide shadow-sm transition"
            >
              Confirm order
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
