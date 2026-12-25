"use client";

import React from "react";
import { Check, CheckCircle2, FastForward, XCircle } from "lucide-react";

export interface OrderData {
  id: string;
  restaurant_name: string;
  status:
    | "PLACED"
    | "ACCEPTED"
    | "PREPARING"
    | "OUT_FOR_DELIVERY"
    | "DELIVERED"
    | "CANCELLED";
  items: Array<{ name: string; quantity: number; line_total: number }>;
  total_amount: number;
  estimated_delivery_mins: number;
  created_at: string;
}

const DISPLAY_STEPS = [
  { key: "PLACED", label: "Placed" },
  { key: "PREPARING", label: "Preparing" },
  { key: "OUT_FOR_DELIVERY", label: "On the way" },
  { key: "DELIVERED", label: "Delivered" },
];

function getDisplayStepIndex(status: OrderData["status"]): number {
  switch (status) {
    case "PLACED":
    case "ACCEPTED":
      return 0;
    case "PREPARING":
      return 1;
    case "OUT_FOR_DELIVERY":
      return 2;
    case "DELIVERED":
      return 3;
    default:
      return -1;
  }
}

export function OrderTracker({
  orders,
  onSimulateStep,
  onCancelOrder,
}: {
  orders: OrderData[];
  onSimulateStep: (orderId: string) => Promise<void>;
  onCancelOrder: (orderId: string) => Promise<void>;
}) {
  return (
    <div className="bg-white rounded-3xl border border-[#EAE3DA] shadow-sm p-4">
      <h2 className="text-xs font-bold uppercase tracking-wider text-[#231F1D] mb-3 flex items-center gap-2">
        <CheckCircle2 className="w-4 h-4 text-[#EE7248]" /> Order Tracker
      </h2>

      {orders.length === 0 ? (
        <p className="text-xs text-[#9B9189] py-4 text-center">
          No active orders yet.
        </p>
      ) : (
        <div className="space-y-3 max-h-80 overflow-y-auto pr-0.5">
          {orders.slice(0, 4).map((order) => {
            const stepIdx = getDisplayStepIndex(order.status);
            const isActive =
              order.status !== "DELIVERED" && order.status !== "CANCELLED";

            return (
              <div
                key={order.id}
                className="p-3 rounded-2xl border border-[#EAE3DA] bg-[#FAF8F5] space-y-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#231F1D] truncate">
                    {order.restaurant_name}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                      order.status === "DELIVERED"
                        ? "bg-emerald-100 text-emerald-700"
                        : order.status === "CANCELLED"
                        ? "bg-rose-100 text-rose-700"
                        : "bg-[#FFF1EB] text-[#EE7248]"
                    }`}
                  >
                    {order.status === "OUT_FOR_DELIVERY"
                      ? "ON THE WAY"
                      : order.status}
                  </span>
                </div>

                {/* 4-Step Stepper: Placed -> Preparing -> On the way -> Delivered */}
                {order.status !== "CANCELLED" && (
                  <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                    {DISPLAY_STEPS.map((s, idx) => {
                      const done = idx <= stepIdx;
                      const current = idx === stepIdx && isActive;
                      return (
                        <div key={s.key} className="flex flex-col items-center gap-1">
                          <div className="flex items-center w-full gap-1">
                            <div
                              className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold shrink-0 ${
                                done
                                  ? "bg-[#EE7248] text-white"
                                  : "bg-[#E6DFD6] text-[#7A716A]"
                              } ${current ? "ring-2 ring-[#F8D0C0]" : ""}`}
                            >
                              {done ? <Check className="w-2.5 h-2.5" /> : idx + 1}
                            </div>
                            {idx < DISPLAY_STEPS.length - 1 && (
                              <div
                                className={`h-0.5 flex-1 rounded-full ${
                                  idx < stepIdx ? "bg-[#EE7248]" : "bg-[#E6DFD6]"
                                }`}
                              />
                            )}
                          </div>
                          <span
                            className={`text-[10px] text-center leading-tight ${
                              done
                                ? "font-semibold text-[#231F1D]"
                                : "text-[#9B9189]"
                            }`}
                          >
                            {s.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="text-[#7A716A] flex justify-between gap-2 pt-1 border-t border-[#EAE3DA]/70">
                  <span className="truncate">
                    {order.items
                      .map((i) => `${i.quantity}x ${i.name}`)
                      .join(", ")}
                  </span>
                  <span className="font-bold text-[#231F1D] shrink-0">
                    ₹{order.total_amount}
                  </span>
                </div>

                {isActive && (
                  <div className="flex gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => onSimulateStep(order.id)}
                      className="flex-1 py-1.5 px-2.5 rounded-full bg-white border border-[#EAE3DA] hover:border-[#EE7248] text-[11px] font-semibold text-[#231F1D] flex items-center justify-center gap-1 transition"
                    >
                      <FastForward className="w-3 h-3 text-[#EE7248]" /> Next Stage
                    </button>
                    {(order.status === "PLACED" ||
                      order.status === "ACCEPTED") && (
                      <button
                        type="button"
                        onClick={() => onCancelOrder(order.id)}
                        className="py-1.5 px-2.5 rounded-full bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 text-[11px] font-semibold flex items-center gap-1 transition"
                      >
                        <XCircle className="w-3 h-3" /> Cancel
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
