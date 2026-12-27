"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useChat } from "ai/react";
import {
  ShoppingBag,
  UtensilsCrossed,
  ShieldCheck,
  MapPin,
  Send,
  LogOut,
  User,
  X,
} from "lucide-react";
import {
  CleanMessageText,
  FriendlyProgressBar,
  RichToolResults,
} from "@/components/ChatRichCards";
import { SmartCart, type CartData } from "@/components/SmartCart";
import { OrderTracker, type OrderData } from "@/components/OrderTracker";

interface UserProfile {
  id: string;
  email: string;
  name: string;
  address: string;
  city: string;
  diet: "veg" | "jain" | "eggetarian" | "nonveg";
  allergens: string[];
  budget: number;
}

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"];
const DIETS: Array<UserProfile["diet"]> = ["veg", "jain", "eggetarian", "nonveg"];

function getMealContext() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) {
    return {
      greeting: "Good morning",
      label: "Breakfast",
      suggestions: [
        { prompt: "Crispy Masala Dosa under ₹350", badge: "Breakfast Pick" },
        { prompt: "Idli Sambar under ₹250" },
        { prompt: "Bhai, ₹300 ke andar breakfast dikhao" },
        { prompt: "Find top-rated Jain-friendly dishes near me" },
      ],
    };
  }
  if (hour >= 12 && hour < 16) {
    return {
      greeting: "Good afternoon",
      label: "Lunch",
      suggestions: [
        { prompt: "Suggest a great lunch within my budget", badge: "Lunch Pick" },
        { prompt: "Veg biryani under ₹400" },
        { prompt: "Order something spicy under ₹300 that arrives in 30 mins" },
        { prompt: "Bhai, ₹400 ke andar lunch dikhao" },
      ],
    };
  }
  if (hour >= 16 && hour < 20) {
    return {
      greeting: "Good evening",
      label: "Evening Snacks",
      suggestions: [
        { prompt: "Chaat or samosa snacks under ₹250", badge: "Evening Pick" },
        { prompt: "Crispy Masala Dosa under ₹350" },
        { prompt: "Bhai, ₹300 ke andar evening snacks dikhao" },
        { prompt: "Veg biryani under ₹400" },
      ],
    };
  }
  return {
    greeting: "Good evening",
    label: "Dinner",
    suggestions: [
      { prompt: "Suggest something comforting for dinner within my budget", badge: "Dinner Pick" },
      { prompt: "Veg biryani under ₹400" },
      { prompt: "Bhai, ₹400 ke andar veg biryani dikhao" },
      { prompt: "Order something spicy under ₹300 that arrives in 30 mins" },
    ],
  };
}

export default function HomePage() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [authError, setAuthError] = useState("");
  const [email, setEmail] = useState("veg@twiggy.in");
  const [password, setPassword] = useState("password123");
  const [name, setName] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [diet, setDiet] = useState<UserProfile["diet"]>("veg");
  const [allergensInput, setAllergensInput] = useState("peanuts");
  const [budget, setBudget] = useState(500);
  const [address, setAddress] = useState("42, 100 Feet Road, Indiranagar");

  const [showProfileModal, setShowProfileModal] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [pendingReplaceDishId, setPendingReplaceDishId] = useState<string | null>(null);
  const [cart, setCart] = useState<CartData | null>(null);
  const [orders, setOrders] = useState<OrderData[]>([]);
  const [sessionStartMs, setSessionStartMs] = useState<number>(() => Date.now());
  const [chatError, setChatError] = useState<string | null>(null);
  const [chatWidthPct, setChatWidthPct] = useState<number>(66);
  const [isResizing, setIsResizing] = useState<boolean>(false);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isResizing) return;
    function handleMouseMove(e: MouseEvent) {
      if (!splitContainerRef.current) return;
      const rect = splitContainerRef.current.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setChatWidthPct(Math.min(78, Math.max(45, pct)));
    }
    function handleMouseUp() {
      setIsResizing(false);
    }
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isResizing]);

  const fetchCartAndOrders = useCallback(async () => {
    try {
      const [cRes, oRes] = await Promise.all([fetch("/api/cart"), fetch("/api/orders")]);
      if (cRes.ok) setCart(await cRes.json());
      if (oRes.ok) {
        const data = await oRes.json();
        setOrders(data.orders || []);
      }
    } catch {
      // ignore transient errors
    }
  }, []);

  const fetchMe = useCallback(async () => {
    setAuthLoading(true);
    try {
      const hasTabSession =
        typeof window !== "undefined" &&
        window.sessionStorage.getItem("twiggy_active_session") === "1";
      if (!hasTabSession) {
        await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
        setUser(null);
        return;
      }
      const res = await fetch("/api/auth/me");
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        await fetchCartAndOrders();
      } else {
        window.sessionStorage.removeItem("twiggy_active_session");
        setUser(null);
      }
    } finally {
      setAuthLoading(false);
    }
  }, [fetchCartAndOrders]);

  useEffect(() => {
    fetchMe();
  }, [fetchMe]);

  const activeOrder = orders.find(
    (o) => o.status !== "DELIVERED" && o.status !== "CANCELLED"
  );

  useEffect(() => {
    if (!activeOrder) return;
    const es = new EventSource(`/api/orders/${activeOrder.id}/stream`);
    es.onmessage = (event) => {
      try {
        const updated: OrderData = JSON.parse(event.data);
        setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      } catch {
        // ignore parse error
      }
    };
    return () => es.close();
  }, [activeOrder?.id]);

  const mealContext = getMealContext();

  const { messages, input, handleInputChange, handleSubmit, isLoading, append, setMessages, reload } =
    useChat({
      api: "/api/chat",
      body: { mealPeriod: mealContext.label },
      onFinish: () => {
        fetchCartAndOrders();
      },
      onError: (err) => {
        const msg = err.message || "";
        if (msg.toLowerCase().includes("network") || msg.toLowerCase().includes("failed to fetch")) {
          setChatError("Connection interrupted (usually a temporary API rate limit). Tap Retry below.");
        } else {
          setChatError(msg || "Failed to reach Genie agent.");
        }
      },
    });

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (authSubmitting) return;
    setAuthError("");
    setAuthSubmitting(true);
    try {
      const endpoint = authMode === "login" ? "/api/auth/login" : "/api/auth/signup";
      const payload =
        authMode === "login"
          ? { email, password }
          : {
              email,
              password,
              name: name || "Twiggy User",
              city,
              address,
              diet,
              allergens: allergensInput
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean),
              budget: Number(budget) || 500,
            };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || "Authentication failed");
        return;
      }
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem("twiggy_active_session", "1");
      }
      setUser(data.user);
      setSessionStartMs(Date.now());
      setMessages([]);
      void fetchCartAndOrders();
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleDemoLogin(demoEmail: string) {
    if (authSubmitting) return;
    setAuthError("");
    setAuthSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: demoEmail, password: "password123" }),
      });
      const data = await res.json();
      if (res.ok) {
        if (typeof window !== "undefined") {
          window.sessionStorage.setItem("twiggy_active_session", "1");
        }
        setUser(data.user);
        setSessionStartMs(Date.now());
        setMessages([]);
        void fetchCartAndOrders();
      } else {
        setAuthError(data.error || "Demo login failed. Did you run npm run seed?");
      }
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleLogout() {
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem("twiggy_active_session");
    }
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setCart(null);
    setOrders([]);
    setMessages([]);
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!user || profileSaving) return;
    setProfileSaving(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: user.name,
          city: user.city,
          address: user.address,
          diet: user.diet,
          allergens: user.allergens,
          budget: Number(user.budget),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        setShowProfileModal(false);
        void fetchCartAndOrders();
      }
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleAddDish(dishId: string, replaceCart = false) {
    setChatError(null);
    setPendingReplaceDishId(null);
    const res = await fetch("/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dish_id: dishId, quantity: 1, replace_cart: replaceCart }),
    });
    const data = await res.json();
    if (!res.ok) {
      if (data.code === "DIFFERENT_RESTAURANT" || String(data.error).includes("DIFFERENT_RESTAURANT")) {
        setPendingReplaceDishId(dishId);
        return;
      }
      setChatError(data.error || "Could not add dish to cart.");
      return;
    }
    setCart(data);
  }

  async function updateQty(dishId: string, qty: number) {
    const res = await fetch("/api/cart", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dish_id: dishId, quantity: qty }),
    });
    if (res.ok) setCart(await res.json());
  }

  async function clearCart() {
    const res = await fetch("/api/cart", { method: "DELETE" });
    if (res.ok) setCart(await res.json());
  }

  async function handleSimulateStep(orderId: string) {
    const res = await fetch(`/api/orders/${orderId}/simulate`, { method: "POST" });
    if (res.ok) {
      const updated = await res.json();
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
    }
  }

  async function handleCancelOrder(orderId: string) {
    const res = await fetch(`/api/orders/${orderId}/cancel`, { method: "POST" });
    if (res.ok) {
      const updated = await res.json();
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
    }
  }

  async function handleConfirmPreviewOrder(
    confirmationId: string,
    highValueConfirmed: boolean
  ) {
    setChatError(null);
    const res = await fetch("/api/orders/place", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        confirmation_id: confirmationId,
        high_value_confirmed: highValueConfirmed,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setChatError(data.error || "Failed to place order.");
      return;
    }
    await fetchCartAndOrders();
    setMessages((prev) => [
      ...prev,
      {
        id: `placed_${Date.now()}`,
        role: "assistant",
        content: `Your order from ${data.restaurant_name} has been placed! Total: ₹${data.total_amount}. Estimated delivery: ${data.estimated_delivery_mins} mins. You can track it live in the Order Tracker.`,
      },
    ]);
  }

  function triggerPreviewInChat() {
    setMobileDrawerOpen(false);
    setChatError(null);
    append({
      role: "user",
      content: "Please preview my order so I can confirm.",
    });
  }

  // Show only active orders or orders placed during this session (newest first)
  const sessionOrders = orders.filter((o) => {
    const isActive = o.status !== "DELIVERED" && o.status !== "CANCELLED";
    const createdMs = new Date(o.created_at).getTime();
    return isActive || (!Number.isNaN(createdMs) && createdMs >= sessionStartMs - 5000);
  });

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-food-pattern text-[#7A716A]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-11 w-11 rounded-2xl bg-[#EE7248] text-white flex items-center justify-center animate-pulse">
            <UtensilsCrossed className="w-5 h-5" />
          </div>
          <span className="text-sm font-medium">Loading Twiggy Genie…</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-food-pattern p-4">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-[#EAE3DA] p-6">
          <div className="flex items-center gap-3 mb-5">
            <div className="h-11 w-11 rounded-2xl bg-[#EE7248] text-white flex items-center justify-center shadow-sm">
              <UtensilsCrossed className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#231F1D]">Twiggy Genie</h1>
              <p className="text-xs text-[#7A716A]">Safety-first AI food ordering</p>
            </div>
          </div>

          <div className="flex gap-2 mb-4 bg-[#FAF8F5] p-1 rounded-2xl border border-[#EAE3DA]">
            <button
              type="button"
              onClick={() => setAuthMode("login")}
              className={`flex-1 py-2 text-xs font-semibold rounded-xl transition ${
                authMode === "login"
                  ? "bg-white shadow-sm text-[#231F1D]"
                  : "text-[#7A716A]"
              }`}
            >
              Log In
            </button>
            <button
              type="button"
              onClick={() => setAuthMode("signup")}
              className={`flex-1 py-2 text-xs font-semibold rounded-xl transition ${
                authMode === "signup"
                  ? "bg-white shadow-sm text-[#231F1D]"
                  : "text-[#7A716A]"
              }`}
            >
              Sign Up
            </button>
          </div>

          {authError && (
            <div className="mb-3 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {authError}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-3">
            {authMode === "signup" && (
              <div>
                <label className="block text-xs font-medium text-[#7A716A] mb-1">
                  Full Name
                </label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  placeholder="Jeevanthi"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#EAE3DA] rounded-2xl bg-[#FAF8F5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#EE7248]/40"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-[#7A716A] mb-1">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 text-sm border border-[#EAE3DA] rounded-2xl bg-[#FAF8F5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#EE7248]/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#7A716A] mb-1">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 text-sm border border-[#EAE3DA] rounded-2xl bg-[#FAF8F5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#EE7248]/40"
              />
            </div>

            {authMode === "signup" && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-[#7A716A] mb-1">
                      City
                    </label>
                    <select
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm border border-[#EAE3DA] rounded-2xl bg-[#FAF8F5]"
                    >
                      {CITIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#7A716A] mb-1">
                      Diet
                    </label>
                    <select
                      value={diet}
                      onChange={(e) => setDiet(e.target.value as UserProfile["diet"])}
                      className="w-full px-3 py-2.5 text-sm border border-[#EAE3DA] rounded-2xl bg-[#FAF8F5]"
                    >
                      {DIETS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-[#7A716A] mb-1">
                      Allergens
                    </label>
                    <input
                      value={allergensInput}
                      onChange={(e) => setAllergensInput(e.target.value)}
                      placeholder="peanuts, dairy"
                      className="w-full px-3.5 py-2.5 text-sm border border-[#EAE3DA] rounded-2xl bg-[#FAF8F5]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#7A716A] mb-1">
                      Budget (₹)
                    </label>
                    <input
                      type="number"
                      value={budget}
                      onChange={(e) => setBudget(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#EAE3DA] rounded-2xl bg-[#FAF8F5]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#7A716A] mb-1">
                    Address
                  </label>
                  <input
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#EAE3DA] rounded-2xl bg-[#FAF8F5]"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full py-3 bg-[#EE7248] hover:bg-[#E06137] disabled:opacity-60 text-white font-semibold text-sm rounded-full shadow-sm transition"
            >
              {authSubmitting
                ? authMode === "login"
                  ? "Logging in…"
                  : "Creating account…"
                : authMode === "login"
                ? "Log In"
                : "Create Account"}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-[#EAE3DA]">
            <p className="text-xs text-[#7A716A] mb-2">Quick Demo Logins:</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={authSubmitting}
                onClick={() => handleDemoLogin("veg@twiggy.in")}
                className="px-3 py-2 text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-2xl hover:bg-emerald-100 disabled:opacity-60 transition"
              >
                Veg + No Peanuts (BLR)
              </button>
              <button
                type="button"
                disabled={authSubmitting}
                onClick={() => handleDemoLogin("nonveg@twiggy.in")}
                className="px-3 py-2 text-xs font-semibold bg-[#FFF1EB] text-[#EE7248] border border-[#F8D0C0] rounded-2xl hover:bg-[#FFE4D8] disabled:opacity-60 transition"
              >
                Non-Veg (Mumbai)
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-food-pattern pb-20 lg:pb-0">
      {/* Header inspired by reference image */}
      <header className="bg-white/90 backdrop-blur border-b border-[#EAE3DA] px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-30">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#EE7248] text-white flex items-center justify-center shadow-sm">
              <UtensilsCrossed className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight text-[#231F1D]">
                Twiggy Genie
              </h1>
              <p className="text-[11px] text-[#7A716A] flex items-center gap-1">
                <MapPin className="w-3 h-3 text-[#EE7248]" /> {user.city}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" /> {user.diet}
          </span>
          {user.allergens.length > 0 && (
            <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
              No {user.allergens.join(", ")}
            </span>
          )}
          <span className="hidden sm:inline-flex px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#FAF8F5] text-[#231F1D] border border-[#EAE3DA]">
            Budget: ₹{user.budget}
          </span>
          <button
            type="button"
            onClick={() => setShowProfileModal(true)}
            className="px-3 py-1.5 rounded-full text-xs font-semibold border border-[#EAE3DA] bg-white hover:bg-[#FAF8F5] text-[#231F1D] flex items-center gap-1.5 transition"
          >
            <User className="w-3.5 h-3.5 text-[#EE7248]" /> Profile
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="px-3 py-1.5 rounded-full text-xs font-medium text-[#7A716A] hover:bg-[#FAF8F5] flex items-center gap-1 transition"
          >
            <LogOut className="w-3.5 h-3.5" /> Logout
          </button>
        </div>
      </header>

      {/* Main Split View with Draggable Slider */}
      <main
        ref={splitContainerRef}
        className={`flex-1 flex flex-col lg:flex-row gap-4 lg:gap-0 p-4 lg:p-5 max-w-7xl w-full mx-auto ${
          isResizing ? "select-none cursor-col-resize" : ""
        }`}
      >
        {/* Chat Column */}
        <section
          style={{ "--chat-w": `${chatWidthPct}%` } as React.CSSProperties}
          className="w-full lg:w-[var(--chat-w)] shrink-0 bg-white rounded-3xl border border-[#EAE3DA] shadow-sm flex flex-col h-[calc(100vh-120px)] overflow-hidden"
        >
          <div className="px-5 py-3.5 border-b border-[#F2ECE4] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#EE7248]" />
              <span className="text-sm font-bold text-[#231F1D]">
                Genie Assistant
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 lg:p-5 space-y-5">
            {messages.length === 0 && (
              <div className="text-center py-10 max-w-lg mx-auto">
                <div className="w-14 h-14 rounded-3xl bg-[#FFF1EB] border border-[#F8D0C0] text-[#EE7248] flex items-center justify-center mx-auto mb-3 shadow-sm">
                  <UtensilsCrossed className="w-7 h-7" />
                </div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF1EB] text-[#EE7248] text-[11px] font-semibold mb-2">
                  {mealContext.greeting} · {mealContext.label}
                </div>
                <h2 className="text-lg font-bold text-[#231F1D]">
                  Hi {user.name}! What are you craving?
                </h2>
                <p className="text-xs text-[#7A716A] mt-1.5 mb-5 leading-relaxed">
                  I&apos;ll respect your <strong className="text-[#231F1D]">{user.diet}</strong> diet
                  {user.allergens.length > 0
                    ? ` and avoid ${user.allergens.join(", ")}`
                    : ""}
                  , show rich dish cards, and wait for your confirmation before placing an order.
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {mealContext.suggestions.map((item) => (
                    <button
                      key={item.prompt}
                      type="button"
                      onClick={() => {
                        setChatError(null);
                        append({ role: "user", content: item.prompt });
                      }}
                      className={`text-xs font-medium px-3.5 py-2 rounded-full border transition inline-flex items-center gap-1.5 ${
                        item.badge
                          ? "bg-[#FFF1EB] text-[#EE7248] border-[#F8D0C0] hover:bg-[#FFE4D8]"
                          : "bg-[#FAF8F5] text-[#231F1D] border-[#EAE3DA] hover:border-[#EE7248] hover:bg-[#FFF1EB] hover:text-[#EE7248]"
                      }`}
                    >
                      {item.badge && (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#EE7248] text-white text-[10px] font-bold">
                          {item.badge}
                        </span>
                      )}
                      {item.prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
              >
                {/* Friendly progress ABOVE assistant reply */}
                {m.role === "assistant" && (
                  <FriendlyProgressBar toolInvocations={m.toolInvocations} />
                )}

                {m.content && (
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      m.role === "user"
                        ? "bg-[#EE7248] text-white rounded-br-md shadow-sm whitespace-pre-wrap"
                        : "bg-[#FAF8F5] text-[#231F1D] border border-[#EAE3DA] rounded-bl-md"
                    }`}
                  >
                    {m.role === "user" ? (
                      m.content
                    ) : (
                      <CleanMessageText content={m.content} />
                    )}
                  </div>
                )}

                {/* Rich interactive cards for restaurants, dishes, and order confirmation */}
                {m.role === "assistant" && (
                  <RichToolResults
                    toolInvocations={m.toolInvocations}
                    onAddDish={(dishId) => handleAddDish(dishId)}
                    onConfirmOrder={handleConfirmPreviewOrder}
                    onCancelPreview={() => {
                      setChatError(null);
                      append({ role: "user", content: "No, let's change the cart first." });
                    }}
                  />
                )}
              </div>
            ))}

            {/* Loading skeleton while Genie is streaming/thinking */}
            {isLoading && (
              <div className="flex flex-col items-start space-y-2 animate-pulse">
                <div className="h-5 w-36 rounded-full bg-[#FFF1EB]" />
                <div className="w-64 rounded-2xl bg-[#FAF8F5] border border-[#EAE3DA] p-3.5 space-y-2">
                  <div className="h-3 bg-[#EAE3DA] rounded-full w-5/6" />
                  <div className="h-3 bg-[#EAE3DA] rounded-full w-2/3" />
                </div>
              </div>
            )}

            {pendingReplaceDishId && (
              <div className="p-3 rounded-2xl bg-[#FFF1EB] border border-[#F8D0C0] text-xs text-[#231F1D] flex flex-wrap items-center justify-between gap-2">
                <span>
                  Your cart has items from another restaurant. Replace your cart with this dish?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingReplaceDishId(null)}
                    className="px-3 py-1 rounded-full bg-white border border-[#EAE3DA] text-[#7A716A] font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddDish(pendingReplaceDishId, true)}
                    className="px-3 py-1 rounded-full bg-[#EE7248] text-white font-semibold"
                  >
                    Replace & Add
                  </button>
                </div>
              </div>
            )}

            {chatError && (
              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center justify-between gap-3">
                <span>{chatError}</span>
                <button
                  type="button"
                  onClick={() => {
                    setChatError(null);
                    reload();
                  }}
                  className="px-3 py-1 rounded-full bg-white border border-rose-200 text-rose-700 font-semibold hover:bg-rose-100 shrink-0 transition"
                >
                  Retry
                </button>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={(e) => {
              setChatError(null);
              handleSubmit(e);
            }}
            className="p-3.5 border-t border-[#F2ECE4] bg-[#FAF8F5]/60 flex gap-2"
          >
            <input
              value={input}
              onChange={handleInputChange}
              placeholder="Ask Genie for veg biryani under ₹400, edit your cart, or track an order…"
              className="flex-1 px-4 py-2.5 text-sm bg-white border border-[#EAE3DA] rounded-full focus:outline-none focus:ring-2 focus:ring-[#EE7248]/40"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="px-5 py-2.5 bg-[#EE7248] hover:bg-[#E06137] disabled:opacity-50 text-white rounded-full flex items-center gap-1.5 text-sm font-semibold shadow-sm transition"
            >
              <Send className="w-4 h-4" />
              {isLoading ? "…" : "Send"}
            </button>
          </form>
        </section>

        {/* Draggable Split Slider (Desktop) */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize chat and cart panels"
          onMouseDown={(e) => {
            e.preventDefault();
            setIsResizing(true);
          }}
          onDoubleClick={() => setChatWidthPct(66)}
          title="Drag to resize (double-click to reset)"
          className="hidden lg:flex w-4 shrink-0 items-center justify-center cursor-col-resize group"
        >
          <div
            className={`w-1.5 h-16 rounded-full transition-colors ${
              isResizing
                ? "bg-[#EE7248]"
                : "bg-[#DFD6CB] group-hover:bg-[#EE7248]"
            }`}
          />
        </div>

        {/* Desktop Right Panel: Smart Cart + Order Tracker */}
        <aside className="hidden lg:block flex-1 min-w-[280px] space-y-4">
          <SmartCart
            cart={cart}
            onUpdateQty={updateQty}
            onClearCart={clearCart}
            onConfirmOrder={triggerPreviewInChat}
          />
          <OrderTracker
            orders={sessionOrders}
            onSimulateStep={handleSimulateStep}
            onCancelOrder={handleCancelOrder}
          />
        </aside>
      </main>

      {/* Mobile Floating Cart Bar */}
      <div className="lg:hidden fixed bottom-3 inset-x-3 z-40">
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          className="w-full py-3 px-4 rounded-full bg-[#EE7248] text-white shadow-lg flex items-center justify-between text-xs font-bold"
        >
          <span className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4" />
            {cart && cart.item_count > 0
              ? `${cart.item_count} item${cart.item_count === 1 ? "" : "s"} in cart`
              : "View Cart & Orders"}
          </span>
          <span>
            {cart && cart.total_amount > 0 ? `₹${cart.total_amount} · Open` : "Open"}
          </span>
        </button>
      </div>

      {/* Mobile Slide-Over Cart & Order Drawer */}
      {mobileDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/40 flex justify-end">
          <div className="w-full max-w-sm bg-[#F6F2EC] h-full overflow-y-auto p-4 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#231F1D]">Cart & Live Orders</h3>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="w-8 h-8 rounded-full bg-white border border-[#EAE3DA] flex items-center justify-center text-[#231F1D]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <SmartCart
              cart={cart}
              onUpdateQty={updateQty}
              onClearCart={clearCart}
              onConfirmOrder={triggerPreviewInChat}
            />
            <OrderTracker
              orders={sessionOrders}
              onSimulateStep={handleSimulateStep}
              onCancelOrder={handleCancelOrder}
            />
          </div>
        </div>
      )}

      {/* Profile Modal */}
      {showProfileModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleSaveProfile}
            className="bg-white rounded-3xl border border-[#EAE3DA] max-w-md w-full p-6 space-y-3.5 shadow-xl"
          >
            <h3 className="text-base font-bold text-[#231F1D]">
              Edit Profile & Guardrails
            </h3>
            <div>
              <label className="block text-xs font-medium text-[#7A716A] mb-1">
                City
              </label>
              <select
                value={user.city}
                onChange={(e) => setUser({ ...user, city: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#EAE3DA] rounded-2xl bg-[#FAF8F5]"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#7A716A] mb-1">
                Address
              </label>
              <input
                value={user.address}
                onChange={(e) => setUser({ ...user, address: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#EAE3DA] rounded-2xl bg-[#FAF8F5]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-[#7A716A] mb-1">
                  Diet
                </label>
                <select
                  value={user.diet}
                  onChange={(e) =>
                    setUser({ ...user, diet: e.target.value as UserProfile["diet"] })
                  }
                  className="w-full px-3 py-2 text-sm border border-[#EAE3DA] rounded-2xl bg-[#FAF8F5]"
                >
                  {DIETS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#7A716A] mb-1">
                  Budget (₹)
                </label>
                <input
                  type="number"
                  value={user.budget}
                  onChange={(e) => setUser({ ...user, budget: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm border border-[#EAE3DA] rounded-2xl bg-[#FAF8F5]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#7A716A] mb-1">
                Allergens (comma-separated)
              </label>
              <input
                value={user.allergens.join(", ")}
                onChange={(e) =>
                  setUser({
                    ...user,
                    allergens: e.target.value
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
                className="w-full px-3 py-2 text-sm border border-[#EAE3DA] rounded-2xl bg-[#FAF8F5]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  setShowProfileModal(false);
                }}
                className="px-4 py-2 text-xs font-semibold text-[#7A716A] hover:bg-[#FAF8F5] rounded-full"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={profileSaving}
                className="px-5 py-2 text-xs font-semibold bg-[#EE7248] text-white rounded-full hover:bg-[#E06137] disabled:opacity-60"
              >
                {profileSaving ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
