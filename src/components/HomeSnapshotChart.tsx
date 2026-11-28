"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
  type ChartConfiguration,
} from "chart.js";
import {
  formatFriendlyDate,
  getLocalDateStr,
  getSortedDaily,
} from "@/lib/helpers";
import type { AppState } from "@/lib/types";

Chart.register(
  LineController,
  LineElement,
  PointElement,
  BarController,
  BarElement,
  LinearScale,
  CategoryScale,
  Filler,
  Tooltip,
  Legend
);

interface HomeSnapshotChartProps {
  state: AppState;
  onOpenTrends: () => void;
  onOpenWeighIn: () => void;
}

type SnapshotMode = "mind" | "weight" | "habits";

function getLastNDays(n: number): string[] {
  const days: string[] = [];
  const today = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    days.push(getLocalDateStr(d));
  }
  return days;
}

function getShortDayLabel(dateStr: string): string {
  const [y, m, da] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, da);
  return dt.toLocaleDateString("en-US", { weekday: "short" }).slice(0, 2);
}

export default function HomeSnapshotChart({
  state,
  onOpenTrends,
  onOpenWeighIn,
}: HomeSnapshotChartProps) {
  const [mode, setMode] = useState<SnapshotMode>("mind");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  const isDark = state.settings.nightMode;
  const last7Days = getLastNDays(7);
  const allDaily = getSortedDaily(state.daily);
  const weightEntries = allDaily
    .filter((e) => e.weight !== null && !Number.isNaN(e.weight))
    .slice(-10);

  const hasMindData = last7Days.some((d) => {
    const e = state.daily[d];
    return e && (e.anxiety !== null || e.sleep !== null);
  });
  const hasWeightData = weightEntries.length > 0;
  const hasHabitsData = last7Days.some((d) => {
    const e = state.daily[d];
    return e && (e.water > 0 || (e.walk !== null && e.walk > 0));
  });

  const showEmpty =
    (mode === "mind" && !hasMindData) ||
    (mode === "weight" && !hasWeightData) ||
    (mode === "habits" && !hasHabitsData);

  // Summary metrics for header strip
  const recentAnx = last7Days
    .map((d) => state.daily[d]?.anxiety)
    .filter((v): v is number => v !== null && v !== undefined);
  const avgAnx7 = recentAnx.length
    ? (recentAnx.reduce((a, b) => a + b, 0) / recentAnx.length).toFixed(1)
    : "--";

  const recentSleep = last7Days
    .map((d) => state.daily[d]?.sleep)
    .filter((v): v is number => v !== null && v !== undefined);
  const avgSleep7 = recentSleep.length
    ? (recentSleep.reduce((a, b) => a + b, 0) / recentSleep.length).toFixed(1)
    : "--";

  const weightDelta =
    weightEntries.length >= 2
      ? Number(weightEntries[weightEntries.length - 1].weight) -
        Number(weightEntries[0].weight)
      : null;

  const avgWater7 = (() => {
    const vals = last7Days
      .map((d) => state.daily[d]?.water)
      .filter((v): v is number => v !== undefined && v > 0);
    return vals.length
      ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1)
      : "0";
  })();

  useEffect(() => {
    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }

    if (showEmpty || !canvasRef.current) return;

    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) return;

    const gridColor = isDark ? "rgba(50, 75, 82, 0.45)" : "rgba(204, 227, 212, 0.45)";
    const tickColor = isDark ? "#94A3B8" : "#64748B";
    const tooltipBg = isDark ? "#0F171A" : "#1B2B30";

    let config: ChartConfiguration;

    if (mode === "mind") {
      const labels = last7Days.map(getShortDayLabel);
      const anxietyData = last7Days.map((d) => state.daily[d]?.anxiety ?? null);
      const sleepData = last7Days.map((d) => state.daily[d]?.sleep ?? null);

      const gradient = ctx.createLinearGradient(0, 0, 0, 180);
      gradient.addColorStop(
        0,
        isDark ? "rgba(45, 212, 191, 0.28)" : "rgba(15, 118, 110, 0.22)"
      );
      gradient.addColorStop(1, "rgba(15, 118, 110, 0.0)");

      config = {
        type: "line",
        data: {
          labels,
          datasets: [
            {
              type: "line",
              label: "Anxiety (1-10)",
              data: anxietyData,
              yAxisID: "y",
              borderColor: isDark ? "#5EEAD4" : "#0F766E",
              backgroundColor: gradient,
              borderWidth: 2.6,
              tension: 0.4,
              fill: true,
              spanGaps: true,
              pointRadius: 4,
              pointHoverRadius: 6,
              pointBackgroundColor: isDark ? "#142024" : "#ffffff",
              pointBorderColor: isDark ? "#5EEAD4" : "#0F766E",
              pointBorderWidth: 2,
              order: 1,
            },
            {
              type: "bar",
              label: "Sleep (hrs)",
              data: sleepData,
              yAxisID: "y1",
              backgroundColor: isDark
                ? "rgba(129, 140, 248, 0.35)"
                : "rgba(99, 102, 241, 0.22)",
              borderColor: isDark
                ? "rgba(129, 140, 248, 0.7)"
                : "rgba(99, 102, 241, 0.55)",
              borderWidth: 1,
              borderRadius: 8,
              barPercentage: 0.48,
              order: 2,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: "index", intersect: false },
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: tooltipBg,
              cornerRadius: 12,
              padding: 10,
              callbacks: {
                title: (items) =>
                  formatFriendlyDate(last7Days[items[0].dataIndex], false),
              },
            },
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: { color: tickColor, font: { size: 10, weight: 600 } },
            },
            y: {
              position: "left",
              min: 0,
              max: 10,
              grid: { color: gridColor },
              ticks: {
                stepSize: 2,
                color: tickColor,
                font: { size: 10 },
              },
            },
            y1: {
              position: "right",
              min: 0,
              max: 12,
              grid: { display: false },
              ticks: {
                stepSize: 3,
                color: isDark ? "#A5B4FC" : "#6366F1",
                font: { size: 10 },
                callback: (v) => `${v}h`,
              },
            },
          },
        },
      };
    } else if (mode === "weight") {
      const labels = weightEntries.map((e) => {
        const [, m, d] = e.date.split("-").map(Number);
        return `${d}/${m}`;
      });
      const values = weightEntries.map((e) => Number(e.weight));
      const target = state.settings.targetWeight;
      const bounds = [...values];
      if (target) bounds.push(Number(target));

      const gradient = ctx.createLinearGradient(0, 0, 0, 180);
      gradient.addColorStop(
        0,
        isDark ? "rgba(116, 176, 139, 0.34)" : "rgba(74, 124, 89, 0.25)"
      );
      gradient.addColorStop(1, "rgba(74, 124, 89, 0.0)");

      const datasets: ChartConfiguration["data"]["datasets"] = [
        {
          label: "Weight (kg)",
          data: values,
          borderColor: isDark ? "#74B08B" : "#4A7C59",
          backgroundColor: gradient,
          borderWidth: 2.8,
          tension: 0.38,
          fill: true,
          pointRadius: values.length === 1 ? 6 : 4,
          pointHoverRadius: 6,
          pointBackgroundColor: isDark ? "#142024" : "#ffffff",
          pointBorderColor: isDark ? "#74B08B" : "#4A7C59",
          pointBorderWidth: 2.2,
        },
      ];

      if (target) {
        datasets.push({
          label: "Target",
          data: values.map(() => Number(target)),
          borderColor: isDark ? "rgba(164, 204, 179, 0.7)" : "rgba(74, 124, 89, 0.6)",
          borderDash: [5, 5],
          borderWidth: 1.5,
          pointRadius: 0,
          fill: false,
        });
      }

      config = {
        type: "line",
        data: { labels, datasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: tooltipBg,
              cornerRadius: 12,
              padding: 10,
              callbacks: {
                title: (items) =>
                  formatFriendlyDate(
                    weightEntries[items[0].dataIndex].date,
                    true
                  ),
                label: (item) =>
                  `${item.dataset.label}: ${Number(item.raw).toFixed(1)} kg`,
              },
            },
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: { color: tickColor, font: { size: 10, weight: 600 } },
            },
            y: {
              suggestedMin: Math.floor(Math.min(...bounds) - 1),
              suggestedMax: Math.ceil(Math.max(...bounds) + 1),
              grid: { color: gridColor },
              ticks: { color: tickColor, font: { size: 10 } },
            },
          },
        },
      };
    } else {
      const labels = last7Days.map(getShortDayLabel);
      const waterData = last7Days.map((d) => state.daily[d]?.water ?? 0);
      const walkData = last7Days.map((d) => state.daily[d]?.walk ?? 0);

      config = {
        type: "bar",
        data: {
          labels,
          datasets: [
            {
              label: "Water (gl)",
              data: waterData,
              yAxisID: "y",
              backgroundColor: isDark
                ? "rgba(56, 189, 248, 0.65)"
                : "rgba(14, 165, 233, 0.7)",
              borderRadius: 8,
              barPercentage: 0.42,
            },
            {
              label: "Walk (min)",
              data: walkData,
              yAxisID: "y1",
              backgroundColor: isDark
                ? "rgba(116, 176, 139, 0.75)"
                : "rgba(74, 124, 89, 0.75)",
              borderRadius: 8,
              barPercentage: 0.42,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: "index", intersect: false },
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: tooltipBg,
              cornerRadius: 12,
              padding: 10,
              callbacks: {
                title: (items) =>
                  formatFriendlyDate(last7Days[items[0].dataIndex], false),
              },
            },
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: { color: tickColor, font: { size: 10, weight: 600 } },
            },
            y: {
              position: "left",
              min: 0,
              suggestedMax: 10,
              grid: { color: gridColor },
              ticks: {
                color: isDark ? "#7DD3FC" : "#0284C7",
                font: { size: 10 },
                callback: (v) => `${v}gl`,
              },
            },
            y1: {
              position: "right",
              min: 0,
              suggestedMax: 45,
              grid: { display: false },
              ticks: {
                color: isDark ? "#A4CCB3" : "#4A7C59",
                font: { size: 10 },
                callback: (v) => `${v}m`,
              },
            },
          },
        },
      };
    }

    chartRef.current = new Chart(ctx, config);

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [mode, isDark, showEmpty, state.daily, state.settings.targetWeight, last7Days, weightEntries]);

  return (
    <div className="bg-white dark:bg-night-800 rounded-3xl p-4 sm:p-5 border border-sage-200/80 dark:border-night-700 shadow-xs space-y-3.5">
      {/* Header + View All Trends */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
            Weekly Pulse &amp; Charts
          </h3>
          <p className="text-[11px] text-slate-400 font-medium">
            {mode === "mind"
              ? `7-day avg anxiety: ${avgAnx7}/10 · sleep: ${avgSleep7}h`
              : mode === "weight"
              ? weightDelta !== null
                ? `Recent trend: ${weightDelta > 0 ? "+" : ""}${weightDelta.toFixed(1)} kg`
                : "Recent weight progression"
              : `7-day avg hydration: ${avgWater7} glasses/day`}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenTrends}
          className="text-[11px] font-bold text-sage-600 dark:text-sage-300 hover:underline shrink-0"
        >
          Full Trends →
        </button>
      </div>

      {/* Mode Pill Tabs */}
      <div className="grid grid-cols-3 gap-1 bg-sage-100/80 dark:bg-night-900 p-1 rounded-2xl">
        {(
          [
            { id: "mind", label: "🌊 Mind & Sleep" },
            { id: "weight", label: "⚖️ Weight" },
            { id: "habits", label: "💧 Habits" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMode(tab.id)}
            className={`py-1.5 px-2 rounded-xl text-[11px] font-bold transition ${
              mode === tab.id
                ? "bg-white dark:bg-night-700 text-sage-700 dark:text-sage-200 shadow-xs"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Legend strip */}
      {!showEmpty && (
        <div className="flex items-center gap-4 text-[10px] font-semibold text-slate-500 dark:text-slate-400 px-1">
          {mode === "mind" && (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-teal-600 dark:bg-teal-300" />
                Anxiety (1–10)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-indigo-400/70" />
                Sleep (hrs)
              </span>
            </>
          )}
          {mode === "weight" && (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-sage-500 dark:bg-sage-400" />
                Logged Weight (kg)
              </span>
              {Boolean(state.settings.targetWeight) && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3.5 border-t-2 border-dashed border-sage-500" />
                  Target ({Number(state.settings.targetWeight).toFixed(1)} kg)
                </span>
              )}
            </>
          )}
          {mode === "habits" && (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-sky-500/80" />
                Water (glasses)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-sage-500/80" />
                Walk (minutes)
              </span>
            </>
          )}
        </div>
      )}

      {/* Chart Canvas */}
      <div className="relative h-44 w-full">
        <canvas ref={canvasRef} />
        {showEmpty && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4 rounded-2xl bg-sage-50/70 dark:bg-night-900/50 border border-dashed border-sage-200 dark:border-night-700">
            <span className="text-2xl mb-1">
              {mode === "mind" ? "🌊" : mode === "weight" ? "⚖️" : "💧"}
            </span>
            <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
              {mode === "mind"
                ? "Start your mind & sleep chart"
                : mode === "weight"
                ? "No weight entries logged yet"
                : "Track water or walking to see trends"}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5 max-w-[230px]">
              {mode === "mind"
                ? "Slide your anxiety level or tap Sleep + below to plot today."
                : mode === "weight"
                ? "Tap Weigh In to record your baseline weight."
                : "Use the quick wellness rings below to log glasses & minutes."}
            </p>
            {mode === "weight" && (
              <button
                type="button"
                onClick={onOpenWeighIn}
                className="mt-2.5 px-3 py-1.5 rounded-xl bg-sage-500 text-white text-[11px] font-bold active:scale-95 transition"
              >
                + Weigh In Now
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
