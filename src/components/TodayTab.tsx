"use client";

import React, { useEffect, useRef, useState } from "react";
import HomeSnapshotChart from "@/components/HomeSnapshotChart";
import { APPETITE_OPTS, CAFFEINE_OPTS, MOODS } from "@/lib/constants";
import {
  calculateStreak,
  formatFriendlyDate,
  getAnxietyMeta,
  getLocalDateStr,
  getSortedDaily,
} from "@/lib/helpers";
import type { AppState, DailyEntry, UserSettings } from "@/lib/types";

interface TodayTabProps {
  userName: string;
  state: AppState;
  onUpdateDaily: (dateStr: string, patch: Partial<DailyEntry>) => Promise<void>;
  onUpdateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  onOpenCalm: () => void;
  onOpenPanicLog: () => void;
  onOpenWeighIn: () => void;
  onOpenTrends: () => void;
  onShowToast: (msg: string, icon?: string) => void;
}

function getLast7DateStrings(): string[] {
  const arr: string[] = [];
  const base = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(base);
    d.setDate(base.getDate() - i);
    arr.push(getLocalDateStr(d));
  }
  return arr;
}

function computeDailyCalmScore(today: DailyEntry | null): {
  score: number | null;
  label: string;
  sublabel: string;
  ringColor: string;
} {
  if (!today) {
    return {
      score: null,
      label: "Ready to check in",
      sublabel: "Log anxiety, sleep or hydration to reveal today's balance score.",
      ringColor: "#4A7C59",
    };
  }

  let points = 0;
  let weightSum = 0;

  if (today.anxiety !== null) {
    // 1 anxiety -> 100 pts, 10 anxiety -> 10 pts
    const anxScore = Math.max(10, 110 - today.anxiety * 10);
    points += anxScore * 0.4;
    weightSum += 0.4;
  }

  if (today.sleep !== null) {
    // Optimal ~7.5-8.5 hrs -> 100 pts
    const diff = Math.abs(today.sleep - 7.8);
    const sleepScore = Math.max(25, Math.min(100, 100 - diff * 18));
    points += sleepScore * 0.25;
    weightSum += 0.25;
  }

  if (today.water > 0) {
    const waterScore = Math.min(100, (today.water / 8) * 100);
    points += waterScore * 0.15;
    weightSum += 0.15;
  }

  if (today.walk !== null && today.walk > 0) {
    const walkScore = Math.min(100, (today.walk / 30) * 100);
    points += walkScore * 0.1;
    weightSum += 0.1;
  }

  if (today.medTaken) {
    points += 100 * 0.1;
    weightSum += 0.1;
  }

  if (weightSum === 0) {
    return {
      score: null,
      label: "Ready to check in",
      sublabel: "Slide your anxiety or tap a wellness ring to build today's score.",
      ringColor: "#4A7C59",
    };
  }

  const score = Math.round(points / weightSum);
  if (score >= 80) {
    return {
      score,
      label: "Calm & Steady",
      sublabel: "Your mind and daily routine are in healthy harmony today.",
      ringColor: "#4A7C59",
    };
  }
  if (score >= 58) {
    return {
      score,
      label: "Balanced Pace",
      sublabel: "Doing well. Stay hydrated and take slow breaths if needed.",
      ringColor: "#0F766E",
    };
  }
  return {
    score,
    label: "Gentle Care Mode",
    sublabel: "Be kind to yourself today — use Panic SOS whenever tension rises.",
    ringColor: "#D97706",
  };
}

function CircularMiniRing({
  progress,
  colorClass,
  icon,
}: {
  progress: number;
  colorClass: string;
  icon: string;
}) {
  const clamped = Math.max(0, Math.min(1, progress));
  const r = 18;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - clamped);

  return (
    <div className="relative w-12 h-12 flex items-center justify-center">
      <svg className="w-12 h-12 -rotate-90" viewBox="0 0 44 44">
        <circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          strokeWidth="4"
          className="stroke-slate-200/70 dark:stroke-night-700"
        />
        <circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          className={`${colorClass} transition-all duration-500`}
        />
      </svg>
      <span className="absolute text-base">{icon}</span>
    </div>
  );
}

export default function TodayTab({
  userName,
  state,
  onUpdateDaily,
  onUpdateSettings,
  onOpenCalm,
  onOpenPanicLog,
  onOpenWeighIn,
  onOpenTrends,
  onShowToast,
}: TodayTabProps) {
  const now = new Date();
  const todayStr = getLocalDateStr(now);
  const hr = now.getHours();
  const firstName = userName.trim().split(/\s+/)[0] || "";
  const baseGreeting =
    hr < 12 ? "Good Morning" : hr < 17 ? "Good Afternoon" : "Peaceful Evening";
  const greeting = firstName ? `${baseGreeting}, ${firstName}` : baseGreeting;
  const dateLabel = now.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  const streak = calculateStreak(state.daily);
  const today = state.daily[todayStr] || null;
  const last7 = getLast7DateStrings();

  const [sliderDraft, setSliderDraft] = useState<number>(
    today && today.anxiety !== null ? today.anxiety : 3
  );
  const [isSliding, setIsSliding] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Inline Quick Weigh-In & Target/Height editors
  const [showQuickWeight, setShowQuickWeight] = useState(false);
  const [quickWeightInput, setQuickWeightInput] = useState("");
  const [showQuickGoal, setShowQuickGoal] = useState(false);
  const [quickTargetInput, setQuickTargetInput] = useState("");
  const [quickHeightInput, setQuickHeightInput] = useState("");

  useEffect(() => {
    if (!isSliding) {
      setSliderDraft(today && today.anxiety !== null ? today.anxiety : 3);
    }
  }, [today, isSliding]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const hasSavedAnxiety = today !== null && today.anxiety !== null;
  const anxietyMeta =
    hasSavedAnxiety || isSliding
      ? getAnxietyMeta(sliderDraft)
      : {
          label: "Slide to check in",
          badgeClass:
            "bg-slate-100 text-slate-500 dark:bg-night-700 dark:text-slate-300",
        };

  function handleAnxietyChange(val: number) {
    setIsSliding(true);
    setSliderDraft(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setIsSliding(false);
      void onUpdateDaily(todayStr, { anxiety: val });
    }, 350);
  }

  function handleAnxietyCommit(val: number) {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setIsSliding(false);
    void onUpdateDaily(todayStr, { anxiety: val });
  }

  const calmScore = computeDailyCalmScore(today);
  const scoreRadius = 34;
  const scoreCirc = 2 * Math.PI * scoreRadius;
  const scoreOffset =
    calmScore.score !== null
      ? scoreCirc * (1 - calmScore.score / 100)
      : scoreCirc * 0.85;

  // Weight, BMI & Target Calculations
  const weightEntries = getSortedDaily(state.daily).filter(
    (e) => e.weight !== null && !Number.isNaN(e.weight)
  );
  const latestW = weightEntries.length
    ? weightEntries[weightEntries.length - 1]
    : null;
  const prevW =
    weightEntries.length > 1 ? weightEntries[weightEntries.length - 2] : null;

  let bmiValue: number | null = null;
  let bmiLabel = "BMI: --";
  if (latestW && latestW.weight !== null) {
    if (state.settings.heightCm && state.settings.heightCm > 0) {
      const hm = state.settings.heightCm / 100;
      bmiValue = latestW.weight / (hm * hm);
      let cat = "Normal";
      if (bmiValue < 18.5) cat = "Under";
      else if (bmiValue >= 25 && bmiValue < 30) cat = "Over";
      else if (bmiValue >= 30) cat = "Obese";
      bmiLabel = `BMI ${bmiValue.toFixed(1)} · ${cat}`;
    } else {
      bmiLabel = "Set height for BMI";
    }
  }

  // BMI visual bar position (15 to 35 scale)
  const bmiMarkerPct =
    bmiValue !== null
      ? Math.max(4, Math.min(96, ((bmiValue - 15) / 20) * 100))
      : null;

  const target = state.settings.targetWeight;
  let targetStatus = "Set in Settings";
  let targetPct = 0;

  if (target && latestW && latestW.weight !== null) {
    const startW = Number(weightEntries[0].weight);
    const curW = Number(latestW.weight);
    const rem = curW - target;
    if (Math.abs(rem) < 0.15) {
      targetStatus = "🎉 Goal reached";
      targetPct = 100;
    } else {
      targetStatus =
        rem > 0
          ? `${rem.toFixed(1)} kg to goal`
          : `${Math.abs(rem).toFixed(1)} kg to gain`;
      const total = Math.abs(startW - target);
      const done = Math.abs(startW - curW);
      const rightDir =
        (startW > target && curW <= startW) ||
        (startW < target && curW >= startW);
      targetPct =
        total > 0.1
          ? rightDir
            ? Math.min(100, Math.max(8, (done / total) * 100))
            : 6
          : 100;
    }
  } else if (target) {
    targetStatus = "Log weight to track";
  }

  const medTaken = today ? Boolean(today.medTaken) : false;

  return (
    <section className="view-section space-y-4">
      {/* Greeting & Date Header */}
      <div className="flex items-center justify-between px-0.5">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50 tracking-tight">
            {greeting}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
            {dateLabel}
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-night-800 border border-sage-200 dark:border-night-700 text-sage-700 dark:text-sage-300 text-xs font-bold shadow-2xs">
          <span>🌿</span>
          <span>{streak > 0 ? `${streak}d streak` : "Day 1"}</span>
        </div>
      </div>

      {/* HERO CARD: Daily Calm & Readiness Ring + 7-Day Rhythm Strip */}
      <div className="bg-white dark:bg-night-800 rounded-3xl p-4 sm:p-5 border border-sage-200/80 dark:border-night-700 shadow-xs space-y-4">
        <div className="flex items-center gap-4">
          {/* SVG Radial Score Ring */}
          <div className="relative w-22 h-22 shrink-0 flex items-center justify-center">
            <svg className="w-22 h-22 -rotate-90" viewBox="0 0 84 84">
              <circle
                cx="42"
                cy="42"
                r={scoreRadius}
                fill="none"
                strokeWidth="7"
                className="stroke-sage-100 dark:stroke-night-700"
              />
              <circle
                cx="42"
                cy="42"
                r={scoreRadius}
                fill="none"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={scoreCirc}
                strokeDashoffset={scoreOffset}
                stroke={calmScore.ringColor}
                className="transition-all duration-700"
              />
            </svg>
            <div className="absolute flex flex-col items-center justify-center text-center">
              <span className="text-xl font-extrabold text-slate-900 dark:text-white leading-none">
                {calmScore.score !== null ? calmScore.score : "--"}
              </span>
              <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 mt-0.5">
                Balance
              </span>
            </div>
          </div>

          {/* Score Narrative & 4 Status Chips */}
          <div className="flex-1 min-w-0 space-y-2">
            <div>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sage-100/90 dark:bg-sage-900/50 text-sage-700 dark:text-sage-200 text-[10px] font-bold uppercase tracking-wide">
                Daily Readiness
              </span>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-50 mt-1 leading-tight">
                {calmScore.label}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                {calmScore.sublabel}
              </p>
            </div>
          </div>
        </div>

        {/* 7-Day Check-In Rhythm Strip */}
        <div className="pt-2 border-t border-sage-100 dark:border-night-700/80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Last 7 Days Rhythm
            </span>
            <span className="text-[10px] font-semibold text-sage-600 dark:text-sage-300">
              {
                last7.filter((d) => {
                  const e = state.daily[d];
                  return (
                    e &&
                    (e.anxiety !== null ||
                      e.weight !== null ||
                      e.medTaken ||
                      e.water > 0)
                  );
                }).length
              }
              /7 active
            </span>
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {last7.map((d) => {
              const e = state.daily[d];
              const isToday = d === todayStr;
              const [y, m, da] = d.split("-").map(Number);
              const dt = new Date(y, m - 1, da);
              const dayLetter = dt
                .toLocaleDateString("en-US", { weekday: "short" })
                .slice(0, 1);

              let dotClass = "bg-slate-200 dark:bg-night-700";
              if (e) {
                if (e.anxiety !== null && e.anxiety >= 7) {
                  dotClass = "bg-amber-400";
                } else if (
                  e.anxiety !== null ||
                  e.weight !== null ||
                  e.medTaken ||
                  e.water > 0
                ) {
                  dotClass = "bg-sage-500 dark:bg-sage-400";
                }
              }

              return (
                <div
                  key={d}
                  className={`py-1.5 rounded-2xl flex flex-col items-center gap-1 border ${
                    isToday
                      ? "bg-sage-50 dark:bg-night-900 border-sage-400 dark:border-sage-500"
                      : "bg-sage-50/40 dark:bg-night-900/40 border-transparent"
                  }`}
                >
                  <span
                    className={`text-[10px] font-bold ${
                      isToday
                        ? "text-sage-700 dark:text-sage-300"
                        : "text-slate-400"
                    }`}
                  >
                    {dayLetter}
                  </span>
                  <span className={`w-2 h-2 rounded-full ${dotClass}`} />
                  <span className="text-[9px] font-semibold text-slate-400">
                    {da}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Prominent Soothing Panic SOS Card */}
      <button
        type="button"
        onClick={onOpenCalm}
        className="w-full text-left rounded-3xl bg-gradient-to-br from-sage-500 via-[#426F50] to-teal-700 dark:from-teal-800 dark:via-sage-800 dark:to-night-800 text-white p-5 shadow-lg shadow-sage-500/20 dark:shadow-black/30 relative overflow-hidden active:scale-[0.99] transition group"
      >
        <div className="absolute -right-6 -top-6 w-28 h-28 rounded-full bg-white/10 pointer-events-none" />
        <div className="absolute right-10 -bottom-8 w-20 h-20 rounded-full bg-teal-300/15 pointer-events-none" />
        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-semibold tracking-wide">
                🫧 Instant Relief
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-medium">
                4-7-8 · Grounding
              </span>
            </div>
            <h3 className="text-lg font-bold leading-snug">
              Feeling Anxious? Open Panic SOS
            </h3>
            <p className="text-xs text-sage-100/90 leading-relaxed">
              Guided breathing circle, 5-4-3-2-1 grounding &amp; gentle
              reassurances.
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0 group-hover:translate-x-0.5 transition">
            <svg
              className="w-5 h-5 text-white"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9 5l7 7-7 7"
              />
            </svg>
          </div>
        </div>
      </button>

      {/* INTERACTIVE CHARTS SECTION ON HOME PAGE */}
      <HomeSnapshotChart
        state={state}
        onOpenTrends={onOpenTrends}
        onOpenWeighIn={onOpenWeighIn}
      />

      {/* Daily Mind & Medication Check-in Card */}
      <div className="bg-white dark:bg-night-800 rounded-3xl p-4 sm:p-5 border border-sage-200/80 dark:border-night-700 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Daily Mind Check-in
            </h3>
            <p className="text-[11px] text-slate-400">
              Instant sync to Turso cloud
            </p>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-sage-50 dark:bg-night-900 border border-sage-200/70 dark:border-night-700 text-[10px] text-sage-700 dark:text-sage-300 font-semibold">
            Auto-saved
          </span>
        </div>

        {/* Anxiety Level Slider */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label
              htmlFor="dash-anxiety-slider"
              className="text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              Anxiety Level
            </label>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${anxietyMeta.badgeClass}`}
            >
              {anxietyMeta.label}
            </span>
          </div>
          <input
            type="range"
            id="dash-anxiety-slider"
            min={1}
            max={10}
            value={sliderDraft}
            onChange={(e) => handleAnxietyChange(Number(e.target.value))}
            onMouseUp={(e) =>
              handleAnxietyCommit(Number((e.target as HTMLInputElement).value))
            }
            onTouchEnd={(e) =>
              handleAnxietyCommit(Number((e.target as HTMLInputElement).value))
            }
            className="calm-slider w-full bg-gradient-to-r from-sage-200 via-teal-200 to-amber-200 dark:from-sage-900 dark:via-teal-900 dark:to-amber-900/60"
          />
          <div className="flex justify-between text-[10px] font-medium text-slate-400 px-0.5">
            <span>1 Calm</span>
            <span>4 Mild</span>
            <span>7 Moderate</span>
            <span>10 High</span>
          </div>
        </div>

        {/* Mood Selector */}
        <div className="space-y-2 pt-1">
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            How is your mind right now?
          </p>
          <div className="grid grid-cols-5 gap-1.5">
            {MOODS.map((m) => {
              const active = today?.mood === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => void onUpdateDaily(todayStr, { mood: m.id })}
                  className={`py-2 rounded-2xl border flex flex-col items-center justify-center gap-0.5 transition active:scale-95 ${
                    active
                      ? "bg-sage-100 dark:bg-sage-900/60 border-sage-500 dark:border-sage-400 ring-2 ring-sage-500/20"
                      : "bg-sage-50/70 dark:bg-night-900/60 border-sage-200/60 dark:border-night-700 hover:bg-sage-100/50"
                  }`}
                >
                  <span className="text-lg">{m.emoji}</span>
                  <span
                    className={`text-[10px] font-semibold ${
                      active
                        ? "text-sage-800 dark:text-sage-200"
                        : "text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    {m.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Medication Taken Toggle */}
        <button
          type="button"
          onClick={() => {
            const nextMed = !medTaken;
            const medTime = nextMed
              ? new Date().toLocaleTimeString("en-US", {
                  hour: "numeric",
                  minute: "2-digit",
                })
              : null;
            void onUpdateDaily(todayStr, { medTaken: nextMed, medTime });
            onShowToast(
              nextMed ? "Medication marked taken" : "Medication unmarked",
              "💊"
            );
          }}
          className="w-full text-left p-3.5 rounded-2xl bg-sage-50 dark:bg-night-900/60 border border-sage-200/70 dark:border-night-700 flex items-center justify-between active:scale-[0.99] transition"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white dark:bg-night-800 flex items-center justify-center text-lg shadow-xs">
              💊
            </div>
            <div>
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Daily Medication
              </p>
              <p
                className={`text-xs font-medium ${
                  medTaken
                    ? "text-sage-600 dark:text-sage-300 font-semibold"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                {medTaken
                  ? today?.medTime
                    ? `Taken at ${today.medTime} ✓`
                    : "Taken today ✓"
                  : "Not taken yet — tap to mark"}
              </p>
            </div>
          </div>
          <div
            className={`w-12 h-7 rounded-full p-1 flex items-center transition-colors ${
              medTaken ? "bg-sage-500" : "bg-slate-200 dark:bg-night-700"
            }`}
          >
            <div
              className={`w-5 h-5 rounded-full bg-white shadow-sm transform transition-transform ${
                medTaken ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </div>
        </button>

        {/* Quick Log Panic Episode Shortcut */}
        <button
          type="button"
          onClick={onOpenPanicLog}
          className="w-full py-2.5 px-4 rounded-2xl bg-amber-50/90 dark:bg-amber-900/20 hover:bg-amber-100/80 dark:hover:bg-amber-900/30 border border-amber-200/80 dark:border-amber-700/40 text-amber-800 dark:text-amber-200 font-semibold text-xs flex items-center justify-center gap-2 active:scale-[0.99] transition"
        >
          <span>📝</span> Log a Panic / Anxiety Episode
        </button>
      </div>

      {/* Weight & Lifestyle Card with Easy Inline Controls */}
      <div className="bg-white dark:bg-night-800 rounded-3xl p-4 sm:p-5 border border-sage-200/80 dark:border-night-700 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Weight &amp; Lifestyle
            </h3>
            <p className="text-[11px] text-slate-400">
              Tap to log right here — no extra screens
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const seed =
                today?.weight ??
                (latestW && latestW.weight !== null ? latestW.weight : "");
              setQuickWeightInput(seed !== "" ? String(seed) : "");
              setShowQuickWeight((v) => !v);
              setShowQuickGoal(false);
            }}
            className="px-3 py-1.5 rounded-xl bg-sage-500 hover:bg-sage-600 text-white text-xs font-bold transition active:scale-95 shadow-xs"
          >
            {showQuickWeight ? "Close" : "+ Weigh In"}
          </button>
        </div>

        {/* Weight + Inline Editor + BMI Spectrum + Target Progress */}
        <div className="p-4 rounded-2xl bg-sage-50 dark:bg-night-900/70 border border-sage-200/60 dark:border-night-700 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                const seed =
                  today?.weight ??
                  (latestW && latestW.weight !== null ? latestW.weight : "");
                setQuickWeightInput(seed !== "" ? String(seed) : "");
                setShowQuickWeight((v) => !v);
                setShowQuickGoal(false);
              }}
              className="text-left group"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Latest Weight
              </p>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-3xl font-extrabold text-slate-900 dark:text-white group-hover:text-sage-600 dark:group-hover:text-sage-300 transition-colors">
                  {latestW && latestW.weight !== null
                    ? Number(latestW.weight).toFixed(1)
                    : "--"}
                </span>
                <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                  kg
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {latestW
                  ? latestW.date === todayStr
                    ? "Logged today · tap to edit"
                    : `Last: ${formatFriendlyDate(latestW.date)} · tap to log`
                  : "Tap to enter today's weight"}
              </p>
            </button>

            <div className="flex flex-col items-end gap-1">
              <button
                type="button"
                onClick={() => {
                  setQuickTargetInput(
                    state.settings.targetWeight !== null
                      ? String(state.settings.targetWeight)
                      : ""
                  );
                  setQuickHeightInput(
                    state.settings.heightCm !== null
                      ? String(state.settings.heightCm)
                      : ""
                  );
                  setShowQuickGoal((v) => !v);
                  setShowQuickWeight(false);
                }}
                className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-white dark:bg-night-800 text-sage-700 dark:text-sage-300 border border-sage-200/70 dark:border-night-600 hover:border-sage-400 transition"
              >
                {bmiLabel}
              </button>
              {latestW &&
                prevW &&
                latestW.weight !== null &&
                prevW.weight !== null && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      latestW.weight - prevW.weight <= 0
                        ? "bg-sage-100 text-sage-700 dark:bg-sage-900/50 dark:text-sage-200"
                        : "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200"
                    }`}
                  >
                    {latestW.weight - prevW.weight > 0 ? "+" : ""}
                    {(latestW.weight - prevW.weight).toFixed(1)} kg
                  </span>
                )}
            </div>
          </div>

          {/* Inline Quick Weigh-In Panel */}
          {showQuickWeight && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = parseFloat(quickWeightInput);
                if (Number.isNaN(parsed) || parsed < 20 || parsed > 300) {
                  onShowToast("Enter weight between 20 and 300 kg", "⚠️");
                  return;
                }
                const rounded = Number(parsed.toFixed(1));
                void onUpdateDaily(todayStr, { weight: rounded });
                setShowQuickWeight(false);
                onShowToast(`Saved ${rounded} kg for today`, "⚖️");
              }}
              className="p-3 rounded-2xl bg-white dark:bg-night-800 border border-sage-200 dark:border-night-600 space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Today&apos;s Weight (kg)
                </span>
                <button
                  type="button"
                  onClick={onOpenWeighIn}
                  className="text-[10px] font-semibold text-sage-600 dark:text-sage-300 hover:underline"
                >
                  Open full log →
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const base = parseFloat(quickWeightInput) || 65;
                    setQuickWeightInput(
                      Math.max(20, Number((base - 0.5).toFixed(1))).toString()
                    );
                  }}
                  className="px-2.5 py-2 rounded-xl bg-sage-50 dark:bg-night-900 border border-sage-200 dark:border-night-700 text-xs font-bold text-slate-600 dark:text-slate-300 active:scale-95"
                >
                  −0.5
                </button>
                <input
                  type="number"
                  step="0.1"
                  min={20}
                  max={300}
                  inputMode="decimal"
                  placeholder="65.0"
                  autoFocus
                  value={quickWeightInput}
                  onChange={(e) => setQuickWeightInput(e.target.value)}
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-sage-50 dark:bg-night-900 border border-sage-300 dark:border-night-600 text-slate-900 dark:text-white font-extrabold text-sm text-center focus:outline-none focus:ring-2 focus:ring-sage-500"
                />
                <button
                  type="button"
                  onClick={() => {
                    const base = parseFloat(quickWeightInput) || 65;
                    setQuickWeightInput(
                      Math.min(300, Number((base + 0.5).toFixed(1))).toString()
                    );
                  }}
                  className="px-2.5 py-2 rounded-xl bg-sage-50 dark:bg-night-900 border border-sage-200 dark:border-night-700 text-xs font-bold text-slate-600 dark:text-slate-300 active:scale-95"
                >
                  +0.5
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-xl bg-sage-500 hover:bg-sage-600 text-white text-xs font-bold active:scale-95 transition"
                >
                  Save
                </button>
              </div>
            </form>
          )}

          {/* Inline Target Weight & Height Panel */}
          {showQuickGoal && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const tw = quickTargetInput.trim();
                const ht = quickHeightInput.trim();
                void onUpdateSettings({
                  targetWeight:
                    tw !== "" ? Number(parseFloat(tw).toFixed(1)) : null,
                  heightCm: ht !== "" ? parseInt(ht, 10) : null,
                });
                setShowQuickGoal(false);
                onShowToast("Target & height updated", "🎯");
              }}
              className="p-3 rounded-2xl bg-white dark:bg-night-800 border border-sage-200 dark:border-night-600 space-y-2.5"
            >
              <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                Quick Target &amp; BMI Setup
              </p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-400 mb-1">
                    Target (kg)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={25}
                    max={250}
                    inputMode="decimal"
                    placeholder="65"
                    value={quickTargetInput}
                    onChange={(e) => setQuickTargetInput(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-sage-50 dark:bg-night-900 border border-sage-200 dark:border-night-700 text-slate-900 dark:text-white font-bold text-xs focus:outline-none focus:ring-2 focus:ring-sage-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-400 mb-1">
                    Height (cm)
                  </label>
                  <input
                    type="number"
                    step={1}
                    min={100}
                    max={240}
                    inputMode="numeric"
                    placeholder="170"
                    value={quickHeightInput}
                    onChange={(e) => setQuickHeightInput(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-sage-50 dark:bg-night-900 border border-sage-200 dark:border-night-700 text-slate-900 dark:text-white font-bold text-xs focus:outline-none focus:ring-2 focus:ring-sage-500"
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowQuickGoal(false)}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-night-700 text-slate-600 dark:text-slate-300 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-xl bg-sage-500 hover:bg-sage-600 text-white text-xs font-bold"
                >
                  Save Goals
                </button>
              </div>
            </form>
          )}

          {/* BMI Visual Spectrum Bar (when height & weight available) */}
          {bmiMarkerPct !== null && (
            <div className="space-y-1">
              <div className="relative h-2 rounded-full bg-gradient-to-r from-sky-300 via-sage-500 via-55% to-amber-400 overflow-visible">
                <div
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white dark:bg-night-900 border-2 border-slate-800 dark:border-white shadow-sm transition-all duration-500"
                  style={{ left: `${bmiMarkerPct}%` }}
                />
              </div>
              <div className="flex justify-between text-[9px] font-semibold text-slate-400">
                <span>Under (&lt;18.5)</span>
                <span>Healthy (18.5–24.9)</span>
                <span>Over (25+)</span>
              </div>
            </div>
          )}

          {/* Target Progress Bar (clickable to set inline) */}
          <button
            type="button"
            onClick={() => {
              setQuickTargetInput(
                state.settings.targetWeight !== null
                  ? String(state.settings.targetWeight)
                  : ""
              );
              setQuickHeightInput(
                state.settings.heightCm !== null
                  ? String(state.settings.heightCm)
                  : ""
              );
              setShowQuickGoal((v) => !v);
              setShowQuickWeight(false);
            }}
            className="w-full text-left block group"
          >
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                Target:{" "}
                <strong className="text-slate-800 dark:text-slate-200">
                  {target ? `${Number(target).toFixed(1)} kg` : "-- kg"}
                </strong>
              </span>
              <span className="font-semibold text-sage-700 dark:text-sage-300 group-hover:underline">
                {target ? targetStatus : "Tap to set target"}
              </span>
            </div>
            <div className="w-full h-2 bg-sage-200/60 dark:bg-night-700 rounded-full overflow-hidden">
              <div
                className="h-full bg-sage-500 dark:bg-sage-400 rounded-full transition-all duration-500"
                style={{ width: `${targetPct}%` }}
              />
            </div>
          </button>
        </div>

        {/* Circular Progress Rings: Water, Sleep, Walk (with 1-tap presets) */}
        <div className="grid grid-cols-3 gap-2">
          {/* Water */}
          <div className="p-2.5 rounded-2xl bg-sky-50/70 dark:bg-night-900/60 border border-sky-100 dark:border-night-700 flex flex-col items-center text-center">
            <CircularMiniRing
              progress={(today?.water || 0) / 8}
              colorClass="stroke-sky-500"
              icon="💧"
            />
            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mt-1">
              Water
            </span>
            <p className="text-sm font-extrabold text-slate-800 dark:text-slate-100 mb-1.5">
              <span>{today?.water || 0}</span>
              <span className="text-[10px] font-medium text-slate-400">
                {" "}
                / 8 gl
              </span>
            </p>
            <div className="flex items-center gap-1 w-full">
              <button
                type="button"
                onClick={() =>
                  void onUpdateDaily(todayStr, {
                    water: Math.max(0, (today?.water || 0) - 1),
                  })
                }
                className="flex-1 py-1.5 rounded-lg bg-white dark:bg-night-800 border border-slate-200/70 dark:border-night-600 text-slate-600 dark:text-slate-300 text-xs font-bold active:scale-95"
              >
                −
              </button>
              <button
                type="button"
                onClick={() =>
                  void onUpdateDaily(todayStr, {
                    water: Math.min(30, (today?.water || 0) + 1),
                  })
                }
                className="flex-1 py-1.5 rounded-lg bg-sky-500 text-white text-xs font-bold active:scale-95"
              >
                +1
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1 w-full mt-1">
              <button
                type="button"
                onClick={() =>
                  void onUpdateDaily(todayStr, {
                    water: Math.min(30, (today?.water || 0) + 2),
                  })
                }
                className="py-1 rounded-md bg-sky-100/80 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300 text-[10px] font-bold active:scale-95"
              >
                +2 gl
              </button>
              <button
                type="button"
                onClick={() => void onUpdateDaily(todayStr, { water: 8 })}
                className="py-1 rounded-md bg-sky-100/80 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300 text-[10px] font-bold active:scale-95"
              >
                8 gl
              </button>
            </div>
          </div>

          {/* Sleep */}
          <div className="p-2.5 rounded-2xl bg-indigo-50/70 dark:bg-night-900/60 border border-indigo-100 dark:border-night-700 flex flex-col items-center text-center">
            <CircularMiniRing
              progress={(today?.sleep ?? 0) / 8}
              colorClass="stroke-indigo-500"
              icon="🌙"
            />
            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mt-1">
              Sleep
            </span>
            <p className="text-sm font-extrabold text-slate-800 dark:text-slate-100 mb-1.5">
              <span>{today && today.sleep !== null ? today.sleep : "--"}</span>
              <span className="text-[10px] font-medium text-slate-400">
                {" "}
                / 8 hr
              </span>
            </p>
            <div className="flex items-center gap-1 w-full">
              <button
                type="button"
                onClick={() =>
                  void onUpdateDaily(todayStr, {
                    sleep: Math.max(
                      0,
                      Number(((today?.sleep ?? 7) - 0.5).toFixed(1))
                    ),
                  })
                }
                className="flex-1 py-1.5 rounded-lg bg-white dark:bg-night-800 border border-slate-200/70 dark:border-night-600 text-slate-600 dark:text-slate-300 text-xs font-bold active:scale-95"
              >
                −
              </button>
              <button
                type="button"
                onClick={() =>
                  void onUpdateDaily(todayStr, {
                    sleep: Math.min(
                      24,
                      Number(((today?.sleep ?? 7) + 0.5).toFixed(1))
                    ),
                  })
                }
                className="flex-1 py-1.5 rounded-lg bg-indigo-500 text-white text-xs font-bold active:scale-95"
              >
                +
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1 w-full mt-1">
              {[7, 8].map((hrs) => (
                <button
                  key={hrs}
                  type="button"
                  onClick={() => void onUpdateDaily(todayStr, { sleep: hrs })}
                  className={`py-1 rounded-md text-[10px] font-bold active:scale-95 ${
                    today?.sleep === hrs
                      ? "bg-indigo-500 text-white"
                      : "bg-indigo-100/80 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300"
                  }`}
                >
                  {hrs}h
                </button>
              ))}
            </div>
          </div>

          {/* Walking */}
          <div className="p-2.5 rounded-2xl bg-sage-100/60 dark:bg-night-900/60 border border-sage-200/60 dark:border-night-700 flex flex-col items-center text-center">
            <CircularMiniRing
              progress={(today?.walk ?? 0) / 30}
              colorClass="stroke-sage-500"
              icon="🚶"
            />
            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mt-1">
              Walk
            </span>
            <p className="text-sm font-extrabold text-slate-800 dark:text-slate-100 mb-1.5">
              <span>{today && today.walk !== null ? today.walk : "--"}</span>
              <span className="text-[10px] font-medium text-slate-400">
                {" "}
                / 30 m
              </span>
            </p>
            <div className="flex items-center gap-1 w-full">
              <button
                type="button"
                onClick={() =>
                  void onUpdateDaily(todayStr, {
                    walk: Math.max(0, (today?.walk ?? 0) - 10),
                  })
                }
                className="flex-1 py-1.5 rounded-lg bg-white dark:bg-night-800 border border-slate-200/70 dark:border-night-600 text-slate-600 dark:text-slate-300 text-xs font-bold active:scale-95"
              >
                −
              </button>
              <button
                type="button"
                onClick={() =>
                  void onUpdateDaily(todayStr, {
                    walk: Math.min(600, (today?.walk ?? 0) + 10),
                  })
                }
                className="flex-1 py-1.5 rounded-lg bg-sage-500 text-white text-xs font-bold active:scale-95"
              >
                +10
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1 w-full mt-1">
              {[15, 30].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => void onUpdateDaily(todayStr, { walk: mins })}
                  className={`py-1 rounded-md text-[10px] font-bold active:scale-95 ${
                    today?.walk === mins
                      ? "bg-sage-500 text-white"
                      : "bg-sage-200/70 dark:bg-sage-900/40 text-sage-800 dark:text-sage-200"
                  }`}
                >
                  {mins}m
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Caffeine Intake (tap again to toggle off) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              ☕ Caffeine Today
            </span>
            <span className="text-[10px] text-slate-400">
              Can heighten anxiety
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {CAFFEINE_OPTS.map((opt) => {
              const active = today?.caffeine === opt;
              const activeStyle =
                opt === "2+ cups"
                  ? "bg-amber-100 dark:bg-amber-900/40 border-amber-400 text-amber-900 dark:text-amber-200"
                  : "bg-sage-100 dark:bg-sage-900/50 border-sage-500 text-sage-800 dark:text-sage-200";
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() =>
                    void onUpdateDaily(todayStr, {
                      caffeine: active ? null : opt,
                    })
                  }
                  className={`py-2 rounded-xl border text-xs font-bold transition active:scale-95 ${
                    active
                      ? activeStyle
                      : "bg-sage-50 dark:bg-night-900/60 border-sage-200/70 dark:border-night-700 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        </div>

        {/* Appetite Level (tap again to toggle off) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              🍽️ Appetite Level
            </span>
            <span className="text-[10px] text-slate-400">
              Track med cravings
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {APPETITE_OPTS.map((opt) => {
              const active = today?.appetite === opt;
              const activeStyle =
                opt === "High"
                  ? "bg-amber-100 dark:bg-amber-900/40 border-amber-400 text-amber-900 dark:text-amber-200"
                  : "bg-sage-100 dark:bg-sage-900/50 border-sage-500 text-sage-800 dark:text-sage-200";
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() =>
                    void onUpdateDaily(todayStr, {
                      appetite: active ? null : opt,
                    })
                  }
                  className={`py-2 rounded-xl border text-xs font-bold transition active:scale-95 ${
                    active
                      ? activeStyle
                      : "bg-sage-50 dark:bg-night-900/60 border-sage-200/70 dark:border-night-700 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
