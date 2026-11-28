"use client";

import React, { useState } from "react";
import type { AppState, AuthUser } from "@/lib/types";

interface AuthScreenProps {
  onAuthenticated: (user: AuthUser, state: AppState) => void;
}

export default function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const endpoint =
        mode === "register" ? "/api/auth/register" : "/api/auth/login";
      const payload =
        mode === "register"
          ? { name: name.trim(), email: email.trim(), password }
          : { email: email.trim(), password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as {
        user?: AuthUser;
        state?: AppState;
        error?: string;
      };

      if (!res.ok || !data.user || !data.state) {
        setError(data.error || "Authentication failed. Please try again.");
        return;
      }

      onAuthenticated(data.user, data.state);
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen max-w-[480px] mx-auto bg-sage-50 dark:bg-night-900 shadow-xl shadow-slate-300/60 dark:shadow-black/50 flex flex-col justify-between px-5 py-8 transition-colors duration-300">
      <div className="space-y-6 my-auto">
        {/* Brand Header */}
        <div className="text-center space-y-2.5">
          <div className="w-16 h-16 mx-auto rounded-3xl bg-gradient-to-br from-sage-500 to-teal-700 flex items-center justify-center shadow-lg shadow-sage-500/30">
            <svg
              className="w-8 h-8 text-white"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 3c-2.5 3.5-6 6.2-6 10.2A6 6 0 0012 19a6 6 0 006-5.8C18 9.2 14.5 6.5 12 3z"
              />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 19v-7"
              />
            </svg>
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              ShantiTrack
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-1">
              Your private space for calm, anxiety &amp; weight balance
            </p>
          </div>
        </div>

        {/* Auth Card */}
        <div className="bg-white dark:bg-night-800 rounded-3xl p-5 sm:p-6 border border-sage-200/80 dark:border-night-700 shadow-sm space-y-5">
          {/* Sign In / Create Account Switcher */}
          <div className="grid grid-cols-2 gap-1.5 bg-sage-100/90 dark:bg-night-900 p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError("");
              }}
              className={`py-2.5 rounded-xl text-xs font-bold transition ${
                mode === "login"
                  ? "bg-white dark:bg-night-700 text-sage-700 dark:text-sage-200 shadow-xs"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError("");
              }}
              className={`py-2.5 rounded-xl text-xs font-bold transition ${
                mode === "register"
                  ? "bg-white dark:bg-night-700 text-sage-700 dark:text-sage-200 shadow-xs"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === "register" && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1"
                >
                  Your Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={60}
                  autoComplete="name"
                  placeholder="e.g. Anas"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-sage-50 dark:bg-night-900 border border-sage-200 dark:border-night-700 text-slate-800 dark:text-slate-100 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-sage-500"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1"
              >
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-sage-50 dark:bg-night-900 border border-sage-200 dark:border-night-700 text-slate-800 dark:text-slate-100 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-sage-500"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  autoComplete={
                    mode === "register" ? "new-password" : "current-password"
                  }
                  placeholder={
                    mode === "register"
                      ? "At least 6 characters"
                      : "Enter your password"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-3.5 pr-14 py-2.5 rounded-2xl bg-sage-50 dark:bg-night-900 border border-sage-200 dark:border-night-700 text-slate-800 dark:text-slate-100 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-sage-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-sage-600 dark:text-sage-300"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-700/50 text-amber-800 dark:text-amber-200 text-xs font-semibold">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 px-5 rounded-2xl bg-sage-500 hover:bg-sage-600 disabled:opacity-60 active:scale-[0.99] text-white font-bold text-sm shadow-md shadow-sage-500/20 transition"
            >
              {loading
                ? mode === "register"
                  ? "Creating Account..."
                  : "Signing In..."
                : mode === "register"
                ? "Create My Private Profile"
                : "Sign In to My Profile"}
            </button>
          </form>
        </div>

        {/* Privacy Promise */}
        <div className="flex items-center justify-center gap-4 text-[11px] text-slate-400 font-medium">
          <span>🔒 Isolated per user</span>
          <span>·</span>
          <span>☁️ Synced to Turso</span>
          <span>·</span>
          <span>📲 Installable PWA</span>
        </div>
      </div>
    </div>
  );
}
