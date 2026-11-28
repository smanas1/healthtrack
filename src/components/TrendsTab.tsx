"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CategoryScale,
  Chart,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
  type Plugin,
} from "chart.js";
import {
  calculateStreak,
  countFrequencies,
  formatFriendlyDate,
  formatFriendlyDateTime,
  getAnxietyMeta,
  getCutoffStr,
  getSortedDaily,
} from "@/lib/helpers";
import type { AppState } from "@/lib/types";

Chart.register(
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Filler,
  Tooltip,
  Legend
);

interface TrendsTabProps {
  state: AppState;
  onOpenDoctorModal: () => void;
  onEditDaily: (dateStr: string) => void;
  onDeleteEpisode: (id: string) => void;
  onDeleteDaily: (dateStr: string) => void;
}

export default function TrendsTab({
  state,
  onOpenDoctorModal,
  onEditDaily,
  onDeleteEpisode,
  onDeleteDaily,
}: TrendsTabProps) {
  const [range, setRange] = useState<"7" | "30" | "all">("30");
  const [histTab, setHistTab] = useState<"panic" | "daily">("panic");

  const weightCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const anxietyCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const weightChartRef = useRef<Chart<"line", number[], string> | null>(null);
  const anxietyChartRef = useRef<Chart<"line", (number | null)[], string> | null>(
    null
  );

  const cutoff = getCutoffStr(range);
  const allDaily = getSortedDaily(state.daily);
  const filteredDaily = cutoff
    ? allDaily.filter((e) => e.date >= cutoff)
    : allDaily;
  const filteredEpisodes = cutoff
    ? state.episodes.filter((ep) => (ep.datetime || "").slice(0, 10) >= cutoff)
    : [...state.episodes];

  const weightEntries = filteredDaily.filter(
    (e) => e.weight !== null && !Number.isNaN(e.weight)
  );
  const allWeightEntries = allDaily.filter(
    (e) => e.weight !== null && !Number.isNaN(e.weight)
  );
  const anxEntries = filteredDaily.filter(
    (e) => e.anxiety !== null && !Number.isNaN(e.anxiety)
  );

  let latestWeightText = "-- kg";
  let weightChangeText = "No weight logged";
  if (allWeightEntries.length > 0) {
    const latest = Number(allWeightEntries[allWeightEntries.length - 1].weight);
    const start = Number(
      (weightEntries.length ? weightEntries[0] : allWeightEntries[0]).weight
    );
    const diff = latest - start;
    latestWeightText = `${latest.toFixed(1)} kg`;
    weightChangeText =
      weightEntries.length > 1
        ? `${diff > 0 ? "+" : ""}${diff.toFixed(1)} kg vs start`
        : "First record";
  }

  let avgAnxietyText = "-- / 10";
  let avgAnxietyLabel = "No check-ins yet";
  if (anxEntries.length > 0) {
    const avg =
      anxEntries.reduce((s, e) => s + Number(e.anxiety), 0) / anxEntries.length;
    avgAnxietyText = `${avg.toFixed(1)} / 10`;
    avgAnxietyLabel =
      getAnxietyMeta(Math.round(avg)).label.split("·")[1]?.trim() || "Average";
  }

  const streak = calculateStreak(state.daily);
  const panicDatesSet = new Set(
    filteredEpisodes.map((ep) => (ep.datetime || "").slice(0, 10))
  );
  const combinedAnxietyDates = Array.from(
    new Set([...anxEntries.map((e) => e.date), ...Array.from(panicDatesSet)])
  ).sort();

  const isDark = state.settings.nightMode;
  const targetWeight = state.settings.targetWeight;

  useEffect(() => {
    const gridColor = isDark ? "#24383E" : "#EEF2EE";
    const tickColor = isDark ? "#94A3B8" : "#64748B";

    if (weightChartRef.current) {
      weightChartRef.current.destroy();
      weightChartRef.current = null;
    }

    if (weightEntries.length > 0 && weightCanvasRef.current) {
      const targetLinePlugin: Plugin<"line"> = {
        id: "targetWeightRefLine",
        afterDatasetsDraw(chart) {
          if (!targetWeight || Number.isNaN(targetWeight)) return;
          const {
            ctx,
            chartArea: { left, right, top, bottom },
            scales: { y },
          } = chart;
          const yPos = y.getPixelForValue(targetWeight);
          if (yPos < top || yPos > bottom) return;
          ctx.save();
          ctx.beginPath();
          ctx.setLineDash([5, 4]);
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = "#4A7C59";
          ctx.moveTo(left, yPos);
          ctx.lineTo(right, yPos);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = "#4A7C59";
          ctx.font = "600 10px Inter, sans-serif";
          ctx.textAlign = "right";
          ctx.fillText(
            `Target ${Number(targetWeight).toFixed(1)} kg`,
            right - 4,
            yPos - 5
          );
          ctx.restore();
        },
      };

      const labels = weightEntries.map((e) => {
        const [, m, d] = e.date.split("-").map(Number);
        return `${d}/${m}`;
      });
      const values = weightEntries.map((e) => Number(e.weight));
      const bounds = [...values];
      if (targetWeight) bounds.push(Number(targetWeight));

      weightChartRef.current = new Chart(weightCanvasRef.current, {
        type: "line",
        data: {
          labels,
          datasets: [
            {
              label: "Weight (kg)",
              data: values,
              borderColor: "#4A7C59",
              backgroundColor: isDark
                ? "rgba(116,176,139,0.16)"
                : "rgba(74,124,89,0.14)",
              borderWidth: 2.5,
              tension: 0.35,
              fill: true,
              pointRadius: values.length === 1 ? 6 : 3.5,
              pointBackgroundColor: isDark ? "#142024" : "#ffffff",
              pointBorderColor: "#4A7C59",
              pointBorderWidth: 2,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: "#1B2B30",
              cornerRadius: 12,
              displayColors: false,
              callbacks: {
                title: (items) =>
                  formatFriendlyDate(
                    weightEntries[items[0].dataIndex].date,
                    true
                  ),
                label: (item) => `Weight: ${Number(item.raw).toFixed(1)} kg`,
              },
            },
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: {
                color: tickColor,
                font: { size: 10 },
                maxTicksLimit: 7,
              },
            },
            y: {
              suggestedMin: Math.floor(Math.min(...bounds) - 1.5),
              suggestedMax: Math.ceil(Math.max(...bounds) + 1.5),
              grid: { color: gridColor },
              ticks: { color: tickColor, font: { size: 10 } },
            },
          },
        },
        plugins: [targetLinePlugin],
      });
    }

    if (anxietyChartRef.current) {
      anxietyChartRef.current.destroy();
      anxietyChartRef.current = null;
    }

    if (combinedAnxietyDates.length > 0 && anxietyCanvasRef.current) {
      const aLabels = combinedAnxietyDates.map((d) => {
        const [, m, da] = d.split("-").map(Number);
        return `${da}/${m}`;
      });
      const aData = combinedAnxietyDates.map((d) => {
        const entry = state.daily[d];
        if (entry && entry.anxiety !== null) return Number(entry.anxiety);
        const dayEps = filteredEpisodes.filter(
          (ep) => (ep.datetime || "").slice(0, 10) === d
        );
        return dayEps.length
          ? Math.max(...dayEps.map((ep) => Number(ep.intensity || 5)))
          : null;
      });

      const pointColors = combinedAnxietyDates.map((d) =>
        panicDatesSet.has(d) ? "#D97706" : "#0F766E"
      );
      const pointRadii = combinedAnxietyDates.map((d) =>
        panicDatesSet.has(d) ? 6 : combinedAnxietyDates.length === 1 ? 5 : 3.5
      );

      anxietyChartRef.current = new Chart(anxietyCanvasRef.current, {
        type: "line",
        data: {
          labels: aLabels,
          datasets: [
            {
              label: "Anxiety",
              data: aData,
              borderColor: "#0F766E",
              backgroundColor: isDark
                ? "rgba(45,212,191,0.12)"
                : "rgba(15,118,110,0.10)",
              borderWidth: 2.3,
              tension: 0.35,
              fill: true,
              pointRadius: pointRadii,
              pointBackgroundColor: pointColors,
              pointBorderColor: isDark ? "#142024" : "#ffffff",
              pointBorderWidth: 2,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: "#1B2B30",
              cornerRadius: 12,
              displayColors: false,
              callbacks: {
                title: (items) =>
                  formatFriendlyDate(
                    combinedAnxietyDates[items[0].dataIndex],
                    true
                  ),
                label: (item) => {
                  const d = combinedAnxietyDates[item.dataIndex];
                  const hasPanic = panicDatesSet.has(d);
                  return `Anxiety: ${item.raw}/10${
                    hasPanic ? " · ⚡ Panic logged" : ""
                  }`;
                },
              },
            },
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: {
                color: tickColor,
                font: { size: 10 },
                maxTicksLimit: 7,
              },
            },
            y: {
              min: 0,
              max: 10,
              grid: { color: gridColor },
              ticks: { stepSize: 2, color: tickColor, font: { size: 10 } },
            },
          },
        },
      });
    }

    return () => {
      if (weightChartRef.current) {
        weightChartRef.current.destroy();
        weightChartRef.current = null;
      }
      if (anxietyChartRef.current) {
        anxietyChartRef.current.destroy();
        anxietyChartRef.current = null;
      }
    };
  });

  const topTriggers = countFrequencies(filteredEpisodes, "triggers");
  const topSymptoms = countFrequencies(filteredEpisodes, "symptoms");
  const maxT = topTriggers.length ? topTriggers[0][1] : 1;
  const maxS = topSymptoms.length ? topSymptoms[0][1] : 1;

  const sortedEps = [...state.episodes].sort((a, b) =>
    (b.datetime || "").localeCompare(a.datetime || "")
  );
  const sortedDailyDesc = [...allDaily].reverse();

  return (
    <section className="view-section space-y-4">
      <div className="flex items-center justify-between px-0.5 gap-2">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50 tracking-tight">
            Trends &amp; Insights
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
            Patterns for you &amp; your doctor
          </p>
        </div>

        <div className="inline-flex bg-sage-200/70 dark:bg-night-800 p-1 rounded-xl shrink-0">
          {(["7", "30", "all"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                range === r
                  ? "bg-white dark:bg-night-700 text-sage-700 dark:text-sage-200 shadow-xs"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              {r === "all" ? "All" : `${r}D`}
            </button>
          ))}
        </div>
      </div>

      {/* Doctor Visit Summary CTA */}
      <button
        type="button"
        onClick={onOpenDoctorModal}
        className="w-full py-3 px-4 rounded-2xl bg-sage-100 dark:bg-night-800 hover:bg-sage-200/70 dark:hover:bg-night-700 border border-sage-300/70 dark:border-night-600 text-sage-800 dark:text-sage-200 font-bold text-xs flex items-center justify-between transition active:scale-[0.99]"
      >
        <span className="flex items-center gap-2">
          <span className="text-base">🩺</span>
          <span>Open 30-Day Doctor Visit Summary</span>
        </span>
        <span className="text-sage-600 dark:text-sage-300">
          View &amp; Copy →
        </span>
      </button>

      {/* Summary 2x2 Stat Cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white dark:bg-night-800 rounded-2xl p-3.5 border border-sage-200/70 dark:border-night-700">
          <p className="text-[10px] font-bold uppercase text-slate-400">
            Latest Weight
          </p>
          <p className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
            {latestWeightText}
          </p>
          <p className="text-[11px] font-semibold text-sage-600 dark:text-sage-300 mt-0.5">
            {weightChangeText}
          </p>
        </div>

        <div className="bg-white dark:bg-night-800 rounded-2xl p-3.5 border border-sage-200/70 dark:border-night-700">
          <p className="text-[10px] font-bold uppercase text-slate-400">
            Avg Anxiety
          </p>
          <p className="text-lg font-extrabold text-teal-700 dark:text-teal-300 mt-0.5">
            {avgAnxietyText}
          </p>
          <p className="text-[11px] font-medium text-slate-400 mt-0.5">
            {avgAnxietyLabel}
          </p>
        </div>

        <div className="bg-white dark:bg-night-800 rounded-2xl p-3.5 border border-sage-200/70 dark:border-night-700">
          <p className="text-[10px] font-bold uppercase text-slate-400">
            Panic Episodes
          </p>
          <p className="text-lg font-extrabold text-amber-700 dark:text-amber-300 mt-0.5">
            {filteredEpisodes.length}
          </p>
          <p className="text-[11px] font-medium text-slate-400 mt-0.5">
            Logged in range
          </p>
        </div>

        <div className="bg-white dark:bg-night-800 rounded-2xl p-3.5 border border-sage-200/70 dark:border-night-700">
          <p className="text-[10px] font-bold uppercase text-slate-400">
            Check-in Streak
          </p>
          <p className="text-lg font-extrabold text-sage-600 dark:text-sage-300 mt-0.5">
            {streak} {streak === 1 ? "day" : "days"}
          </p>
          <p className="text-[11px] font-medium text-slate-400 mt-0.5">
            Consistent care
          </p>
        </div>
      </div>

      {/* Chart 1: Weight Trend */}
      <div className="bg-white dark:bg-night-800 rounded-3xl p-4 border border-sage-200/70 dark:border-night-700 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
            ⚖️ Weight Trend (kg)
          </span>
          {Boolean(targetWeight) && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-sage-600 dark:text-sage-300">
              <span className="w-4 border-t-2 border-dashed border-sage-500 inline-block" />{" "}
              Target
            </span>
          )}
        </div>
        <div className="relative h-48 w-full">
          <canvas ref={weightCanvasRef} />
          {weightEntries.length === 0 && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
              <span className="text-2xl mb-1.5">⚖️</span>
              <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                No weight records in this range
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Log your weight to see your gentle trend line.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Chart 2: Daily Anxiety Level + Panic Markers */}
      <div className="bg-white dark:bg-night-800 rounded-3xl p-4 border border-sage-200/70 dark:border-night-700 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
            🌊 Daily Anxiety Level
          </span>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />{" "}
            Panic Day
          </span>
        </div>
        <div className="relative h-48 w-full">
          <canvas ref={anxietyCanvasRef} />
          {combinedAnxietyDates.length === 0 && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
              <span className="text-2xl mb-1.5">🌊</span>
              <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                No anxiety check-ins yet
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Move the Anxiety slider on the Today tab to start tracking.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Top Triggers & Symptoms */}
      <div className="bg-white dark:bg-night-800 rounded-3xl p-4 border border-sage-200/70 dark:border-night-700 shadow-xs space-y-4">
        <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider">
          Top Triggers &amp; Symptoms
        </h3>
        {filteredEpisodes.length === 0 ? (
          <p className="text-xs text-slate-400">
            Log panic episodes to automatically uncover your top triggers and
            symptoms.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                Top Triggers
              </p>
              {topTriggers.length === 0 ? (
                <p className="text-[11px] text-slate-400">None selected yet</p>
              ) : (
                topTriggers.map(([name, count]) => (
                  <div key={name} className="space-y-1">
                    <div className="flex justify-between text-[11px] font-semibold">
                      <span className="text-slate-700 dark:text-slate-200">
                        {name}
                      </span>
                      <span className="text-slate-400">{count}×</span>
                    </div>
                    <div className="w-full h-1.5 bg-sage-100 dark:bg-night-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-amber-500 rounded-full"
                        style={{ width: `${(count / maxT) * 100}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-bold text-sage-700 dark:text-sage-300">
                Common Symptoms
              </p>
              {topSymptoms.length === 0 ? (
                <p className="text-[11px] text-slate-400">None selected yet</p>
              ) : (
                topSymptoms.map(([name, count]) => (
                  <div key={name} className="space-y-1">
                    <div className="flex justify-between text-[11px] font-semibold">
                      <span className="text-slate-700 dark:text-slate-200">
                        {name}
                      </span>
                      <span className="text-slate-400">{count}×</span>
                    </div>
                    <div className="w-full h-1.5 bg-sage-100 dark:bg-night-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-sage-500 rounded-full"
                        style={{ width: `${(count / maxS) * 100}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Recent History */}
      <div className="space-y-3 pt-1">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
            Recent History
          </h3>
          <div className="inline-flex bg-sage-200/60 dark:bg-night-800 p-0.5 rounded-xl">
            <button
              type="button"
              onClick={() => setHistTab("panic")}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                histTab === "panic"
                  ? "bg-white dark:bg-night-700 text-sage-700 dark:text-sage-200 shadow-xs"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              Panic Logs
            </button>
            <button
              type="button"
              onClick={() => setHistTab("daily")}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                histTab === "daily"
                  ? "bg-white dark:bg-night-700 text-sage-700 dark:text-sage-200 shadow-xs"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              Daily Logs
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          {histTab === "panic" ? (
            sortedEps.length === 0 ? (
              <div className="bg-white dark:bg-night-800 rounded-2xl p-5 border border-sage-200/70 dark:border-night-700 text-center">
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  No panic episodes logged
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  That&apos;s great! If one happens, you can log it in the Log
                  tab.
                </p>
              </div>
            ) : (
              sortedEps.map((ep) => {
                const meta = getAnxietyMeta(ep.intensity);
                return (
                  <div
                    key={ep.id}
                    className="bg-white dark:bg-night-800 rounded-2xl p-3.5 border border-sage-200/70 dark:border-night-700 flex items-start justify-between gap-2.5"
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                          {formatFriendlyDateTime(ep.datetime)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                        <span className="text-[11px] text-slate-400 font-semibold">
                          {ep.duration || 0} min
                        </span>
                      </div>
                      {ep.symptoms?.length > 0 && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">
                          <strong>Symptoms:</strong> {ep.symptoms.join(", ")}
                        </p>
                      )}
                      {ep.triggers?.length > 0 && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          <strong>Triggers:</strong> {ep.triggers.join(", ")}
                        </p>
                      )}
                      {ep.helped?.length > 0 && (
                        <p className="text-[11px] text-sage-700 dark:text-sage-300">
                          <strong>Helped:</strong> {ep.helped.join(", ")}
                        </p>
                      )}
                      {ep.note && (
                        <p className="text-[11px] italic text-slate-500 dark:text-slate-400">
                          &ldquo;{ep.note}&rdquo;
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteEpisode(ep.id)}
                      aria-label="Delete episode"
                      className="p-2 rounded-xl text-slate-400 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-night-700 shrink-0 transition"
                    >
                      🗑️
                    </button>
                  </div>
                );
              })
            )
          ) : sortedDailyDesc.length === 0 ? (
            <div className="bg-white dark:bg-night-800 rounded-2xl p-5 border border-sage-200/70 dark:border-night-700 text-center">
              <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                No daily health entries yet
              </p>
            </div>
          ) : (
            sortedDailyDesc.map((e) => {
              const chips: string[] = [];
              if (e.anxiety !== null) chips.push(`🌊 Anx ${e.anxiety}/10`);
              if (e.sleep !== null) chips.push(`🌙 ${e.sleep}h`);
              if (e.water) chips.push(`💧 ${e.water}`);
              if (e.walk !== null) chips.push(`🚶 ${e.walk}m`);
              if (e.caffeine) chips.push(`☕ ${e.caffeine}`);
              if (e.appetite) chips.push(`🍽️ ${e.appetite}`);
              if (e.medTaken) chips.push("💊 Med");

              return (
                <div
                  key={e.date}
                  className="bg-white dark:bg-night-800 rounded-2xl p-3.5 border border-sage-200/70 dark:border-night-700 flex items-start justify-between gap-2.5"
                >
                  <div
                    onClick={() => onEditDaily(e.date)}
                    className="space-y-1.5 min-w-0 flex-1 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                        {formatFriendlyDate(e.date, true)}
                      </span>
                      {e.weight !== null && (
                        <span className="px-2 py-0.5 rounded-full bg-sage-100 dark:bg-sage-900/50 text-sage-700 dark:text-sage-200 text-[11px] font-bold">
                          {Number(e.weight).toFixed(1)} kg
                        </span>
                      )}
                      {e.mood && (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                          {e.mood}
                        </span>
                      )}
                    </div>
                    {chips.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {chips.map((c) => (
                          <span
                            key={c}
                            className="text-[10px] px-2 py-0.5 rounded-lg bg-sage-50 dark:bg-night-900 text-slate-600 dark:text-slate-300 border border-sage-200/50 dark:border-night-700"
                          >
                            {c}
                          </span>
                        ))}
                      </div>
                    )}
                    {e.notes && (
                      <p className="text-[11px] italic text-slate-500 dark:text-slate-400">
                        &ldquo;{e.notes}&rdquo;
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteDaily(e.date)}
                    aria-label="Delete daily log"
                    className="p-2 rounded-xl text-slate-400 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-night-700 shrink-0 transition"
                  >
                    🗑️
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}
