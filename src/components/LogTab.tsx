"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  APPETITE_OPTS,
  CAFFEINE_OPTS,
  HELPED_LIST,
  SYMPTOM_LIST,
  TRIGGER_LIST,
} from "@/lib/constants";
import {
  formatFriendlyDate,
  getAnxietyMeta,
  getLocalDateStr,
  getLocalDateTimeInput,
} from "@/lib/helpers";
import type { AppState, DailyEntry, PanicEpisode } from "@/lib/types";

interface LogTabProps {
  state: AppState;
  subTab: "panic" | "daily";
  selectedDate: string;
  focusWeightNonce: number;
  onChangeSubTab: (sub: "panic" | "daily") => void;
  onSaveEpisode: (episode: PanicEpisode) => Promise<void>;
  onSaveDaily: (dateStr: string, patch: Partial<DailyEntry>) => Promise<void>;
  onShowToast: (msg: string, icon?: string) => void;
}

export default function LogTab({
  state,
  subTab,
  selectedDate,
  focusWeightNonce,
  onChangeSubTab,
  onSaveEpisode,
  onSaveDaily,
  onShowToast,
}: LogTabProps) {
  // Panic form state
  const [panicDatetime, setPanicDatetime] = useState(() =>
    getLocalDateTimeInput()
  );
  const [panicDuration, setPanicDuration] = useState("10");
  const [panicIntensity, setPanicIntensity] = useState(6);
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [triggers, setTriggers] = useState<string[]>([]);
  const [helped, setHelped] = useState<string[]>([]);
  const [panicNote, setPanicNote] = useState("");
  const [savingPanic, setSavingPanic] = useState(false);

  // Daily form state
  const [dailyDate, setDailyDate] = useState(
    selectedDate || getLocalDateStr()
  );
  const [dailyWeight, setDailyWeight] = useState("");
  const [dailySleep, setDailySleep] = useState("");
  const [dailyWater, setDailyWater] = useState("");
  const [dailyWalk, setDailyWalk] = useState("");
  const [dailyAnxiety, setDailyAnxiety] = useState(3);
  const [dailyAppetite, setDailyAppetite] = useState<string | null>(null);
  const [dailyCaffeine, setDailyCaffeine] = useState<string | null>(null);
  const [dailyMed, setDailyMed] = useState(false);
  const [dailyNotes, setDailyNotes] = useState("");
  const [savingDaily, setSavingDaily] = useState(false);

  const weightInputRef = useRef<HTMLInputElement | null>(null);

  const hydrateDailyForm = (dateStr: string) => {
    const e = state.daily[dateStr];
    setDailyWeight(e && e.weight !== null ? String(e.weight) : "");
    setDailySleep(e && e.sleep !== null ? String(e.sleep) : "");
    setDailyWater(e && e.water ? String(e.water) : "");
    setDailyWalk(e && e.walk !== null ? String(e.walk) : "");
    setDailyAnxiety(e && e.anxiety !== null ? e.anxiety : 3);
    setDailyAppetite(e ? e.appetite : null);
    setDailyCaffeine(e ? e.caffeine : null);
    setDailyMed(e ? Boolean(e.medTaken) : false);
    setDailyNotes(e?.notes || "");
  };

  useEffect(() => {
    const target = selectedDate || getLocalDateStr();
    setDailyDate(target);
    hydrateDailyForm(target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate, subTab]);

  useEffect(() => {
    if (subTab === "daily" && focusWeightNonce > 0) {
      setTimeout(() => weightInputRef.current?.focus(), 100);
    }
  }, [focusWeightNonce, subTab]);

  const toggleChip = (
    list: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    item: string
  ) => {
    setter(
      list.includes(item) ? list.filter((x) => x !== item) : [...list, item]
    );
  };

  const panicMeta = getAnxietyMeta(panicIntensity);
  const dailyMeta = getAnxietyMeta(dailyAnxiety);

  async function handlePanicSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSavingPanic(true);
    try {
      const ep: PanicEpisode = {
        id: `ep_${Date.now()}`,
        datetime: panicDatetime || getLocalDateTimeInput(),
        intensity: panicIntensity,
        duration: Math.max(1, parseInt(panicDuration, 10) || 10),
        symptoms,
        triggers,
        helped,
        note: panicNote.trim(),
      };
      await onSaveEpisode(ep);
      setPanicDatetime(getLocalDateTimeInput());
      setPanicDuration("10");
      setPanicIntensity(6);
      setSymptoms([]);
      setTriggers([]);
      setHelped([]);
      setPanicNote("");
      onShowToast("Panic episode logged safely", "🌿");
    } finally {
      setSavingPanic(false);
    }
  }

  async function handleDailySubmit(e: React.FormEvent) {
    e.preventDefault();
    setSavingDaily(true);
    try {
      const dateStr = dailyDate || getLocalDateStr();
      const existing = state.daily[dateStr];
      const wRaw = dailyWeight.trim();
      const sRaw = dailySleep.trim();
      const waRaw = dailyWater.trim();
      const wkRaw = dailyWalk.trim();

      const patch: Partial<DailyEntry> = {
        weight: wRaw !== "" ? Number(parseFloat(wRaw).toFixed(1)) : null,
        sleep: sRaw !== "" ? Number(parseFloat(sRaw).toFixed(1)) : null,
        water: waRaw !== "" ? Math.max(0, parseInt(waRaw, 10)) : 0,
        walk: wkRaw !== "" ? Math.max(0, parseInt(wkRaw, 10)) : null,
        anxiety: dailyAnxiety,
        appetite: dailyAppetite,
        caffeine: dailyCaffeine,
        medTaken: dailyMed,
        medTime:
          dailyMed && !existing?.medTime
            ? new Date().toLocaleTimeString("en-US", {
                hour: "numeric",
                minute: "2-digit",
              })
            : dailyMed
            ? existing?.medTime ?? null
            : null,
        notes: dailyNotes.trim(),
      };

      await onSaveDaily(dateStr, patch);
      onShowToast(`Saved entry for ${formatFriendlyDate(dateStr)}`, "✅");
    } finally {
      setSavingDaily(false);
    }
  }

  return (
    <section className="view-section space-y-4">
      <div className="px-0.5">
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50 tracking-tight">
          Log Record
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
          Track episodes or daily weight &amp; health
        </p>
      </div>

      {/* Sub-Tab Switcher */}
      <div className="grid grid-cols-2 gap-1.5 bg-sage-200/60 dark:bg-night-800 p-1 rounded-2xl">
        <button
          type="button"
          onClick={() => onChangeSubTab("panic")}
          className={`py-2.5 rounded-xl text-xs font-bold transition ${
            subTab === "panic"
              ? "bg-white dark:bg-night-700 text-sage-700 dark:text-sage-200 shadow-xs"
              : "text-slate-500 dark:text-slate-400"
          }`}
        >
          ⚡ Panic Episode
        </button>
        <button
          type="button"
          onClick={() => onChangeSubTab("daily")}
          className={`py-2.5 rounded-xl text-xs font-bold transition ${
            subTab === "daily"
              ? "bg-white dark:bg-night-700 text-sage-700 dark:text-sage-200 shadow-xs"
              : "text-slate-500 dark:text-slate-400"
          }`}
        >
          ⚖️ Daily Weight/Health
        </button>
      </div>

      {/* SUB-TAB A: PANIC EPISODE */}
      {subTab === "panic" ? (
        <form
          onSubmit={handlePanicSubmit}
          className="bg-white dark:bg-night-800 rounded-3xl p-5 border border-sage-200/70 dark:border-night-700 shadow-xs space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="panic-datetime"
                className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1"
              >
                Date &amp; Time
              </label>
              <input
                type="datetime-local"
                id="panic-datetime"
                required
                value={panicDatetime}
                onChange={(e) => setPanicDatetime(e.target.value)}
                className="w-full px-3 py-2.5 rounded-2xl bg-sage-50 dark:bg-night-900 border border-sage-200 dark:border-night-700 text-slate-800 dark:text-slate-100 font-semibold text-xs focus:outline-none focus:ring-2 focus:ring-sage-500"
              />
            </div>
            <div>
              <label
                htmlFor="panic-duration"
                className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1"
              >
                Duration (minutes)
              </label>
              <input
                type="number"
                id="panic-duration"
                min={1}
                max={300}
                inputMode="numeric"
                required
                value={panicDuration}
                onChange={(e) => setPanicDuration(e.target.value)}
                className="w-full px-3 py-2.5 rounded-2xl bg-sage-50 dark:bg-night-900 border border-sage-200 dark:border-night-700 text-slate-800 dark:text-slate-100 font-bold text-sm focus:outline-none focus:ring-2 focus:ring-sage-500"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="panic-intensity"
                className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase"
              >
                Intensity (1–10)
              </label>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${panicMeta.badgeClass}`}
              >
                {panicMeta.label}
              </span>
            </div>
            <input
              type="range"
              id="panic-intensity"
              min={1}
              max={10}
              value={panicIntensity}
              onChange={(e) => setPanicIntensity(Number(e.target.value))}
              className="calm-slider w-full bg-sage-100 dark:bg-night-700"
            />
          </div>

          <div>
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-2">
              Symptoms Felt
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SYMPTOM_LIST.map((item) => {
                const active = symptoms.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleChip(symptoms, setSymptoms, item)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition active:scale-95 ${
                      active
                        ? "bg-sage-500 border-sage-500 text-white shadow-xs"
                        : "bg-sage-50 dark:bg-night-900 border-sage-200 dark:border-night-700 text-slate-600 dark:text-slate-300 hover:bg-sage-100/70"
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-2">
              Possible Triggers
            </p>
            <div className="flex flex-wrap gap-1.5">
              {TRIGGER_LIST.map((item) => {
                const active = triggers.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleChip(triggers, setTriggers, item)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition active:scale-95 ${
                      active
                        ? "bg-sage-500 border-sage-500 text-white shadow-xs"
                        : "bg-sage-50 dark:bg-night-900 border-sage-200 dark:border-night-700 text-slate-600 dark:text-slate-300 hover:bg-sage-100/70"
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-2">
              What Helped
            </p>
            <div className="flex flex-wrap gap-1.5">
              {HELPED_LIST.map((item) => {
                const active = helped.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleChip(helped, setHelped, item)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition active:scale-95 ${
                      active
                        ? "bg-sage-500 border-sage-500 text-white shadow-xs"
                        : "bg-sage-50 dark:bg-night-900 border-sage-200 dark:border-night-700 text-slate-600 dark:text-slate-300 hover:bg-sage-100/70"
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="panic-note"
              className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1"
            >
              Short Note (Optional)
            </label>
            <textarea
              id="panic-note"
              rows={2}
              value={panicNote}
              onChange={(e) => setPanicNote(e.target.value)}
              placeholder="Where were you? Any thoughts you want to share with your doctor?"
              className="w-full px-3.5 py-2.5 rounded-2xl bg-sage-50 dark:bg-night-900 border border-sage-200 dark:border-night-700 text-slate-800 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-sage-500 resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={savingPanic}
            className="w-full py-3.5 px-5 rounded-2xl bg-sage-500 hover:bg-sage-600 disabled:opacity-60 active:scale-[0.99] text-white font-bold text-sm shadow-md shadow-sage-500/20 transition"
          >
            {savingPanic ? "Saving..." : "Save Panic Episode"}
          </button>
        </form>
      ) : (
        /* SUB-TAB B: DAILY WEIGHT & HEALTH */
        <form
          onSubmit={handleDailySubmit}
          className="bg-white dark:bg-night-800 rounded-3xl p-5 border border-sage-200/70 dark:border-night-700 shadow-xs space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="daily-date"
                className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1"
              >
                Date
              </label>
              <input
                type="date"
                id="daily-date"
                required
                value={dailyDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setDailyDate(val);
                  if (val) hydrateDailyForm(val);
                }}
                className="w-full px-3 py-2.5 rounded-2xl bg-sage-50 dark:bg-night-900 border border-sage-200 dark:border-night-700 text-slate-800 dark:text-slate-100 font-semibold text-xs focus:outline-none focus:ring-2 focus:ring-sage-500"
              />
            </div>
            <div>
              <label
                htmlFor="daily-weight"
                className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1"
              >
                Weight (kg)
              </label>
              <input
                ref={weightInputRef}
                type="number"
                id="daily-weight"
                step="0.1"
                min={20}
                max={300}
                inputMode="decimal"
                placeholder="e.g. 68.5"
                value={dailyWeight}
                onChange={(e) => setDailyWeight(e.target.value)}
                className="w-full px-3 py-2.5 rounded-2xl bg-sage-50 dark:bg-night-900 border border-sage-200 dark:border-night-700 text-slate-800 dark:text-slate-100 font-bold text-sm focus:outline-none focus:ring-2 focus:ring-sage-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label
                htmlFor="daily-sleep"
                className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1"
              >
                Sleep (hrs)
              </label>
              <input
                type="number"
                id="daily-sleep"
                step="0.5"
                min={0}
                max={24}
                inputMode="decimal"
                placeholder="7.5"
                value={dailySleep}
                onChange={(e) => setDailySleep(e.target.value)}
                className="w-full px-2.5 py-2.5 rounded-2xl bg-sage-50 dark:bg-night-900 border border-sage-200 dark:border-night-700 text-slate-800 dark:text-slate-100 font-bold text-sm text-center focus:outline-none focus:ring-2 focus:ring-sage-500"
              />
            </div>
            <div>
              <label
                htmlFor="daily-water"
                className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1"
              >
                Water (gl)
              </label>
              <input
                type="number"
                id="daily-water"
                min={0}
                max={30}
                inputMode="numeric"
                placeholder="8"
                value={dailyWater}
                onChange={(e) => setDailyWater(e.target.value)}
                className="w-full px-2.5 py-2.5 rounded-2xl bg-sage-50 dark:bg-night-900 border border-sage-200 dark:border-night-700 text-slate-800 dark:text-slate-100 font-bold text-sm text-center focus:outline-none focus:ring-2 focus:ring-sage-500"
              />
            </div>
            <div>
              <label
                htmlFor="daily-walk"
                className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1"
              >
                Walk (min)
              </label>
              <input
                type="number"
                id="daily-walk"
                step={5}
                min={0}
                max={600}
                inputMode="numeric"
                placeholder="30"
                value={dailyWalk}
                onChange={(e) => setDailyWalk(e.target.value)}
                className="w-full px-2.5 py-2.5 rounded-2xl bg-sage-50 dark:bg-night-900 border border-sage-200 dark:border-night-700 text-slate-800 dark:text-slate-100 font-bold text-sm text-center focus:outline-none focus:ring-2 focus:ring-sage-500"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="daily-anxiety"
                className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase"
              >
                Overall Anxiety (1–10)
              </label>
              <span className="text-xs font-bold text-sage-700 dark:text-sage-300">
                {dailyMeta.label}
              </span>
            </div>
            <input
              type="range"
              id="daily-anxiety"
              min={1}
              max={10}
              value={dailyAnxiety}
              onChange={(e) => setDailyAnxiety(Number(e.target.value))}
              className="calm-slider w-full bg-sage-100 dark:bg-night-700"
            />
          </div>

          <div>
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1.5">
              Appetite
            </p>
            <div className="grid grid-cols-3 gap-2">
              {APPETITE_OPTS.map((opt) => {
                const active = dailyAppetite === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() =>
                      setDailyAppetite((cur) => (cur === opt ? null : opt))
                    }
                    className={`py-2 rounded-xl border text-xs font-bold transition ${
                      active
                        ? "bg-sage-500 border-sage-500 text-white"
                        : "bg-sage-50 dark:bg-night-900 border-sage-200 dark:border-night-700 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1.5">
              Caffeine
            </p>
            <div className="grid grid-cols-3 gap-2">
              {CAFFEINE_OPTS.map((opt) => {
                const active = dailyCaffeine === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() =>
                      setDailyCaffeine((cur) => (cur === opt ? null : opt))
                    }
                    className={`py-2 rounded-xl border text-xs font-bold transition ${
                      active
                        ? "bg-sage-500 border-sage-500 text-white"
                        : "bg-sage-50 dark:bg-night-900 border-sage-200 dark:border-night-700 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>

          <label
            htmlFor="daily-med"
            className="flex items-center justify-between p-3.5 rounded-2xl bg-sage-50 dark:bg-night-900 border border-sage-200 dark:border-night-700 cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <span className="text-lg">💊</span>
              <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Medication Taken
              </span>
            </div>
            <input
              type="checkbox"
              id="daily-med"
              checked={dailyMed}
              onChange={(e) => setDailyMed(e.target.checked)}
              className="w-5 h-5 accent-sage-600 rounded cursor-pointer"
            />
          </label>

          <div>
            <label
              htmlFor="daily-notes"
              className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1"
            >
              Daily Notes (Optional)
            </label>
            <textarea
              id="daily-notes"
              rows={2}
              value={dailyNotes}
              onChange={(e) => setDailyNotes(e.target.value)}
              placeholder="Sleep quality, cravings, side effects..."
              className="w-full px-3.5 py-2.5 rounded-2xl bg-sage-50 dark:bg-night-900 border border-sage-200 dark:border-night-700 text-slate-800 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-sage-500 resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={savingDaily}
            className="w-full py-3.5 px-5 rounded-2xl bg-sage-500 hover:bg-sage-600 disabled:opacity-60 active:scale-[0.99] text-white font-bold text-sm shadow-md shadow-sage-500/20 transition"
          >
            {savingDaily ? "Saving..." : "Save Daily Entry"}
          </button>
        </form>
      )}
    </section>
  );
}
