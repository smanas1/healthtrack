"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  copyTextToClipboard,
  downloadRecurringIcs,
  generateDoctorSummary,
  getLocalDateStr,
} from "@/lib/helpers";
import type { AppState, AuthUser, UserSettings } from "@/lib/types";

interface SettingsModalProps {
  open: boolean;
  user: AuthUser;
  settings: UserSettings;
  state: AppState;
  canInstallPwa: boolean;
  onInstallPwa: () => Promise<void>;
  onClose: () => void;
  onUpdateUserName: (name: string) => Promise<void>;
  onLogout: () => Promise<void>;
  onUpdateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  onImportState: (data: unknown) => Promise<void>;
  onRequestResetAll: () => void;
  onShowToast: (msg: string, icon?: string) => void;
}

export function SettingsModal({
  open,
  user,
  settings,
  state,
  canInstallPwa,
  onInstallPwa,
  onClose,
  onUpdateUserName,
  onLogout,
  onUpdateSettings,
  onImportState,
  onRequestResetAll,
  onShowToast,
}: SettingsModalProps) {
  const [displayName, setDisplayName] = useState(user.name);
  const [targetWeight, setTargetWeight] = useState("");
  const [heightCm, setHeightCm] = useState("");
  const [weightTime, setWeightTime] = useState("08:00");
  const [medTime, setMedTime] = useState("22:00");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setDisplayName(user.name);
      setTargetWeight(
        settings.targetWeight !== null ? String(settings.targetWeight) : ""
      );
      setHeightCm(settings.heightCm !== null ? String(settings.heightCm) : "");
      setWeightTime(settings.weightReminderTime || "08:00");
      setMedTime(settings.medReminderTime || "22:00");
    }
  }, [open, settings, user.name]);

  if (!open) return null;

  const notifActive =
    settings.notificationsEnabled &&
    typeof window !== "undefined" &&
    "Notification" in window &&
    Notification.permission === "granted";

  async function handleProfileSubmit(e: React.FormEvent) {
    e.preventDefault();
    const tw = targetWeight.trim();
    const ht = heightCm.trim();
    await onUpdateSettings({
      targetWeight: tw !== "" ? Number(parseFloat(tw).toFixed(1)) : null,
      heightCm: ht !== "" ? parseInt(ht, 10) : null,
    });
    onShowToast("Profile goals saved", "🎯");
  }

  async function handleEnableNotif() {
    if (!("Notification" in window)) {
      onShowToast("Browser notifications unavailable — use .ics button!", "ℹ️");
      return;
    }
    try {
      let perm = Notification.permission;
      if (perm === "default") perm = await Notification.requestPermission();
      if (perm === "granted") {
        await onUpdateSettings({ notificationsEnabled: true });
        new Notification("ShantiTrack", {
          body: "Gentle daily reminders are now enabled!",
        });
        onShowToast("Browser reminders active!", "🔔");
      } else {
        onShowToast(
          "Blocked in browser. Use the .ics Calendar button.",
          "⚠️"
        );
      }
    } catch {
      onShowToast("Use the .ics Calendar button for reliable alerts.", "ℹ️");
    }
  }

  function handleExportJson() {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `shantitrack-backup-${getLocalDateStr()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onShowToast("Backup exported as JSON", "⬇️");
  }

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs"
    >
      <div className="bg-sage-50 dark:bg-night-900 w-full max-w-[480px] max-h-[90vh] rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-4 bg-white dark:bg-night-800 border-b border-sage-200/70 dark:border-night-700 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
              Settings &amp; Reminders
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Goals, phone alerts &amp; Turso cloud backups
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-night-700 text-slate-600 dark:text-slate-300 flex items-center justify-center font-bold text-sm"
          >
            ✕
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto">
          {/* Account & Profile Card */}
          <div className="bg-white dark:bg-night-800 rounded-3xl p-4 border border-sage-200/70 dark:border-night-700 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sage-500 to-teal-700 text-white font-extrabold text-sm flex items-center justify-center shrink-0">
                  {(user.name || user.email || "U").charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-50 truncate">
                    {user.name}
                  </p>
                  <p className="text-[11px] text-slate-400 truncate">
                    {user.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void onLogout()}
                className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700/40 text-amber-800 dark:text-amber-300 font-bold text-xs shrink-0 active:scale-95 transition"
              >
                Sign Out
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = displayName.trim();
                if (trimmed.length < 2) {
                  onShowToast("Name must be at least 2 characters", "⚠️");
                  return;
                }
                void onUpdateUserName(trimmed);
              }}
              className="flex items-center gap-2 pt-1"
            >
              <input
                type="text"
                minLength={2}
                maxLength={60}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Display name"
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-sage-50 dark:bg-night-900 border border-sage-200 dark:border-night-700 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sage-500"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-xl bg-sage-100 dark:bg-night-700 text-sage-800 dark:text-sage-200 font-bold text-xs shrink-0 active:scale-95"
              >
                Update Name
              </button>
            </form>
          </div>

          {canInstallPwa && (
            <div className="bg-gradient-to-r from-sage-500 to-teal-700 text-white rounded-3xl p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold">📲 Install ShantiTrack App</p>
                <p className="text-[11px] text-sage-100">
                  Add to home screen for offline-ready mobile use
                </p>
              </div>
              <button
                type="button"
                onClick={() => void onInstallPwa()}
                className="px-3.5 py-2 rounded-xl bg-white text-sage-700 font-bold text-xs shrink-0 active:scale-95 transition"
              >
                Install
              </button>
            </div>
          )}

          {/* Profile Goals */}
          <form
            onSubmit={handleProfileSubmit}
            className="bg-white dark:bg-night-800 rounded-3xl p-4 border border-sage-200/70 dark:border-night-700 space-y-3"
          >
            <h4 className="text-xs font-bold uppercase tracking-wider text-sage-700 dark:text-sage-300">
              🎯 Profile &amp; Goals
            </h4>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="set-target-weight"
                  className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1"
                >
                  Target Weight (kg)
                </label>
                <input
                  type="number"
                  id="set-target-weight"
                  step="0.1"
                  min={25}
                  max={250}
                  inputMode="decimal"
                  placeholder="65"
                  value={targetWeight}
                  onChange={(e) => setTargetWeight(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-sage-50 dark:bg-night-900 border border-sage-200 dark:border-night-700 text-slate-800 dark:text-slate-100 font-bold text-sm focus:outline-none focus:ring-2 focus:ring-sage-500"
                />
              </div>
              <div>
                <label
                  htmlFor="set-height"
                  className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1"
                >
                  Height (cm) for BMI
                </label>
                <input
                  type="number"
                  id="set-height"
                  step={1}
                  min={100}
                  max={240}
                  inputMode="numeric"
                  placeholder="170"
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-sage-50 dark:bg-night-900 border border-sage-200 dark:border-night-700 text-slate-800 dark:text-slate-100 font-bold text-sm focus:outline-none focus:ring-2 focus:ring-sage-500"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-2xl bg-sage-500 hover:bg-sage-600 text-white font-bold text-xs transition active:scale-[0.99]"
            >
              Save Profile
            </button>
          </form>

          {/* Daily Reminders */}
          <div className="bg-white dark:bg-night-800 rounded-3xl p-4 border border-sage-200/70 dark:border-night-700 space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-sage-700 dark:text-sage-300">
              ⏰ Daily Reminders
            </h4>

            <div className="p-3 rounded-2xl bg-sage-50 dark:bg-night-900/70 border border-sage-200/60 dark:border-night-700 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    ⚖️ Daily Weight Check
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Morning before breakfast is best
                  </p>
                </div>
                <input
                  type="time"
                  value={weightTime}
                  onChange={(e) => {
                    const val = e.target.value || "08:00";
                    setWeightTime(val);
                    void onUpdateSettings({ weightReminderTime: val });
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-night-800 border border-sage-200 dark:border-night-600 text-slate-800 dark:text-slate-100 font-bold text-xs"
                />
              </div>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => void handleEnableNotif()}
                  className="w-full py-2 px-3 rounded-xl bg-white dark:bg-night-800 border border-sage-200 dark:border-night-600 text-sage-700 dark:text-sage-200 font-bold text-xs hover:bg-sage-100/60 transition"
                >
                  {notifActive
                    ? `🔔 Browser Notifications Active (${weightTime})`
                    : "🔔 Enable Browser Notification"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadRecurringIcs({
                      timeStr: weightTime,
                      summary: "⚖️ ShantiTrack: Daily Weigh-In & Check-in",
                      description:
                        "Gentle reminder to check your weight and log how you feel in ShantiTrack.",
                      filename: "shantitrack-weight-reminder.ics",
                    });
                    onShowToast("Calendar reminder (.ics) downloaded!", "📅");
                  }}
                  className="w-full py-2.5 px-3 rounded-xl bg-sage-500 hover:bg-sage-600 text-white font-bold text-xs transition"
                >
                  📅 Add Daily Phone Calendar Reminder (.ics)
                </button>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-sage-50 dark:bg-night-900/70 border border-sage-200/60 dark:border-night-700 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    💊 Daily Medication Time
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Consistent schedule helps stability
                  </p>
                </div>
                <input
                  type="time"
                  value={medTime}
                  onChange={(e) => {
                    const val = e.target.value || "22:00";
                    setMedTime(val);
                    void onUpdateSettings({ medReminderTime: val });
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-night-800 border border-sage-200 dark:border-night-600 text-slate-800 dark:text-slate-100 font-bold text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  downloadRecurringIcs({
                    timeStr: medTime,
                    summary: "💊 ShantiTrack: Daily Medication Reminder",
                    description:
                      "Time to take your scheduled daily medication and mark it in ShantiTrack.",
                    filename: "shantitrack-medication-reminder.ics",
                  });
                  onShowToast("Calendar reminder (.ics) downloaded!", "📅");
                }}
                className="w-full py-2.5 px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs transition"
              >
                📅 Add Medication Calendar Reminder (.ics)
              </button>
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              Tip: Downloading the .ics file adds a repeating daily alert to
              your phone&apos;s Calendar so it works even when your browser is
              closed.
            </p>
          </div>

          {/* Data & Privacy */}
          <div className="bg-white dark:bg-night-800 rounded-3xl p-4 border border-sage-200/70 dark:border-night-700 space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-sage-700 dark:text-sage-300">
              💾 Data &amp; Privacy
            </h4>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleExportJson}
                className="py-2.5 px-3 rounded-2xl bg-slate-100 dark:bg-night-700 hover:bg-slate-200 dark:hover:bg-night-600 text-slate-700 dark:text-slate-200 font-bold text-xs transition"
              >
                ⬇️ Export JSON
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="py-2.5 px-3 rounded-2xl bg-slate-100 dark:bg-night-700 hover:bg-slate-200 dark:hover:bg-night-600 text-slate-700 dark:text-slate-200 font-bold text-xs transition"
              >
                ⬆️ Import JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = async () => {
                    try {
                      const parsed = JSON.parse(String(reader.result));
                      await onImportState(parsed);
                      onShowToast("Backup imported successfully!", "✅");
                    } catch {
                      onShowToast("Invalid JSON backup file", "⚠️");
                    } finally {
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }
                  };
                  reader.readAsText(file);
                }}
              />
            </div>
            <button
              type="button"
              onClick={onRequestResetAll}
              className="w-full py-2.5 rounded-2xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700/40 text-amber-800 dark:text-amber-300 font-bold text-xs transition"
            >
              Reset All Data
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface DoctorModalProps {
  open: boolean;
  state: AppState;
  onClose: () => void;
  onShowToast: (msg: string, icon?: string) => void;
}

export function DoctorModal({
  open,
  state,
  onClose,
  onShowToast,
}: DoctorModalProps) {
  if (!open) return null;
  const summaryText = generateDoctorSummary(state.daily, state.episodes);

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4"
    >
      <div className="bg-white dark:bg-night-800 rounded-3xl max-w-md w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl border border-sage-200 dark:border-night-700">
        <div className="px-5 py-4 border-b border-sage-200/70 dark:border-night-700 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
              🩺 Doctor Visit Summary
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Last 30 days overview
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-night-700 text-slate-600 dark:text-slate-300 flex items-center justify-center font-bold text-sm"
          >
            ✕
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3">
          <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-700 dark:text-slate-200 bg-sage-50 dark:bg-night-900 p-4 rounded-2xl border border-sage-200/70 dark:border-night-700">
            {summaryText}
          </pre>
        </div>

        <div className="p-4 border-t border-sage-200/70 dark:border-night-700 flex items-center gap-2.5">
          <button
            type="button"
            onClick={async () => {
              const copied = await copyTextToClipboard(summaryText);
              onShowToast(
                copied
                  ? "Summary copied for your doctor!"
                  : "Please select & copy text manually",
                copied ? "📋" : "ℹ️"
              );
            }}
            className="flex-1 py-3 px-4 rounded-2xl bg-sage-500 hover:bg-sage-600 text-white font-bold text-xs transition active:scale-[0.99]"
          >
            📋 Copy Summary for Doctor
          </button>
        </div>
      </div>
    </div>
  );
}

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  okLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmModal({
  open,
  title,
  message,
  okLabel,
  onCancel,
  onConfirm,
}: ConfirmModalProps) {
  if (!open) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4"
    >
      <div className="bg-white dark:bg-night-800 rounded-3xl max-w-xs w-full p-5 shadow-2xl border border-sage-200 dark:border-night-700 space-y-4">
        <div className="space-y-1">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
            {title}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-300 leading-relaxed">
            {message}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 py-2.5 rounded-2xl bg-slate-100 dark:bg-night-700 text-slate-700 dark:text-slate-200 font-bold text-xs"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="flex-1 py-2.5 rounded-2xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs"
          >
            {okLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
