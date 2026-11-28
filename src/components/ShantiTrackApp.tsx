"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import AuthScreen from "@/components/AuthScreen";
import CalmTab from "@/components/CalmTab";
import LogTab from "@/components/LogTab";
import { ConfirmModal, DoctorModal, SettingsModal } from "@/components/Modals";
import TodayTab from "@/components/TodayTab";
import TrendsTab from "@/components/TrendsTab";
import { STORAGE_KEY } from "@/lib/constants";
import {
  createEmptyDaily,
  formatFriendlyDate,
  getLocalDateStr,
} from "@/lib/helpers";
import {
  DEFAULT_STATE,
  type AppState,
  type AuthUser,
  type DailyEntry,
  type PanicEpisode,
  type UserSettings,
} from "@/lib/types";

type TabId = "today" | "calm" | "log" | "trends";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface ShantiTrackAppProps {
  initialUser: AuthUser | null;
  initialState: AppState;
  initialDbConnected: boolean;
}

export default function ShantiTrackApp({
  initialUser,
  initialState,
  initialDbConnected,
}: ShantiTrackAppProps) {
  const [user, setUser] = useState<AuthUser | null>(initialUser);
  const [state, setState] = useState<AppState>(initialState);
  const [activeTab, setActiveTab] = useState<TabId>("today");
  const [logSubTab, setLogSubTab] = useState<"panic" | "daily">("panic");
  const [logSelectedDate, setLogSelectedDate] = useState<string>(() =>
    getLocalDateStr()
  );
  const [focusWeightNonce, setFocusWeightNonce] = useState(0);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [doctorOpen, setDoctorOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    okLabel: string;
    onConfirm: (() => void) | null;
  }>({
    open: false,
    title: "Confirm",
    message: "",
    okLabel: "Confirm",
    onConfirm: null,
  });

  const [toast, setToast] = useState<{
    visible: boolean;
    msg: string;
    icon: string;
  }>({ visible: false, msg: "Saved", icon: "🌿" });
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [syncStatus, setSyncStatus] = useState<"synced" | "syncing" | "offline">(
    initialDbConnected ? "synced" : "offline"
  );
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  const showToast = useCallback((msg: string, icon = "🌿") => {
    setToast({ visible: true, msg, icon });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast((t) => ({ ...t, visible: false }));
    }, 2500);
  }, []);

  // Persist user-scoped local offline cache
  useEffect(() => {
    if (!user) return;
    try {
      localStorage.setItem(`${STORAGE_KEY}_${user.id}`, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state, user]);

  // Apply Night Calm Mode class to <html>
  useEffect(() => {
    document.documentElement.classList.toggle("dark", state.settings.nightMode);
  }, [state.settings.nightMode]);

  // Register PWA SW & capture install prompt
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Ignore SW registration failure
      });
    }

    const handleInstallPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handleInstallPrompt);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
    };
  }, []);

  // Hydrate from API if user is logged in and initial SSR fallback occurred
  useEffect(() => {
    if (!user || initialDbConnected) return;

    fetch("/api/state")
      .then((res) => {
        if (res.status === 401) {
          setUser(null);
          return null;
        }
        return res.ok ? res.json() : Promise.reject(res.status);
      })
      .then((payload: { user: AuthUser; state: AppState } | null) => {
        if (!payload) return;
        setUser(payload.user);
        setState(payload.state);
        setSyncStatus("synced");
      })
      .catch(() => {
        try {
          const cached = localStorage.getItem(`${STORAGE_KEY}_${user.id}`);
          if (cached) {
            const parsed = JSON.parse(cached) as Partial<AppState>;
            setState({
              settings: {
                ...DEFAULT_STATE.settings,
                ...(parsed.settings || {}),
              },
              daily: parsed.daily || {},
              episodes: Array.isArray(parsed.episodes) ? parsed.episodes : [],
            });
          }
        } catch {
          // Ignore cache parse error
        }
        setSyncStatus("offline");
      });
  }, [user, initialDbConnected]);

  const handleUnauthorized = useCallback(() => {
    setUser(null);
    setState(structuredClone(DEFAULT_STATE));
    setSettingsOpen(false);
    setDoctorOpen(false);
    showToast("Session expired — please sign in again", "🔒");
  }, [showToast]);

  // Reminder polling loop
  const stateRef = useRef(state);
  stateRef.current = state;

  const updateSettings = useCallback(
    async (patch: Partial<UserSettings>) => {
      if (!user) return;
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
      setSyncStatus("syncing");
      try {
        const res = await fetch("/api/settings", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        if (res.status === 401) {
          handleUnauthorized();
          return;
        }
        if (!res.ok) throw new Error("Failed");
        setSyncStatus("synced");
      } catch {
        setSyncStatus("offline");
      }
    },
    [user, handleUnauthorized]
  );

  useEffect(() => {
    if (!user) return;
    const id = setInterval(() => {
      const s = stateRef.current.settings;
      if (!s.notificationsEnabled) return;
      if (!("Notification" in window) || Notification.permission !== "granted")
        return;

      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(
        now.getMinutes()
      ).padStart(2, "0")}`;
      const todayStr = getLocalDateStr(now);

      if (hhmm === s.weightReminderTime && s.lastWeightNotified !== todayStr) {
        void updateSettings({ lastWeightNotified: todayStr });
        try {
          new Notification("ShantiTrack · Daily Weigh-In", {
            body: "Gentle reminder to check your weight and daily mind check-in.",
          });
        } catch {
          // Ignore
        }
      }

      if (hhmm === s.medReminderTime && s.lastMedNotified !== todayStr) {
        void updateSettings({ lastMedNotified: todayStr });
        try {
          new Notification("ShantiTrack · Medication Reminder", {
            body: "Time for your scheduled daily medication.",
          });
        } catch {
          // Ignore
        }
      }
    }, 30000);

    return () => clearInterval(id);
  }, [user, updateSettings]);

  const updateDaily = useCallback(
    async (dateStr: string, patch: Partial<DailyEntry>) => {
      if (!user) return;
      let mergedEntry: DailyEntry | null = null;
      setState((prev) => {
        const existing = prev.daily[dateStr] || createEmptyDaily(dateStr);
        mergedEntry = { ...existing, ...patch, date: dateStr };
        return {
          ...prev,
          daily: {
            ...prev.daily,
            [dateStr]: mergedEntry,
          },
        };
      });

      setSyncStatus("syncing");
      try {
        const res = await fetch("/api/daily", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(mergedEntry || { date: dateStr, ...patch }),
        });
        if (res.status === 401) {
          handleUnauthorized();
          return;
        }
        if (!res.ok) throw new Error("Failed");
        setSyncStatus("synced");
      } catch {
        setSyncStatus("offline");
      }
    },
    [user, handleUnauthorized]
  );

  const saveEpisode = useCallback(
    async (ep: PanicEpisode) => {
      if (!user) return;
      setState((prev) => ({
        ...prev,
        episodes: [ep, ...prev.episodes],
      }));
      setSyncStatus("syncing");
      try {
        const res = await fetch("/api/episodes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(ep),
        });
        if (res.status === 401) {
          handleUnauthorized();
          return;
        }
        if (!res.ok) throw new Error("Failed");
        setSyncStatus("synced");
      } catch {
        setSyncStatus("offline");
      }
      setActiveTab("trends");
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [user, handleUnauthorized]
  );

  const deleteEpisode = useCallback(
    (id: string) => {
      setConfirmState({
        open: true,
        title: "Delete Episode?",
        message: "Remove this panic episode record?",
        okLabel: "Delete",
        onConfirm: async () => {
          setState((prev) => ({
            ...prev,
            episodes: prev.episodes.filter((ep) => ep.id !== id),
          }));
          setSyncStatus("syncing");
          try {
            const res = await fetch(
              `/api/episodes/${encodeURIComponent(id)}`,
              { method: "DELETE" }
            );
            if (res.status === 401) {
              handleUnauthorized();
              return;
            }
            if (!res.ok) throw new Error("Failed");
            setSyncStatus("synced");
          } catch {
            setSyncStatus("offline");
          }
          showToast("Episode removed", "🗑️");
        },
      });
    },
    [showToast, handleUnauthorized]
  );

  const deleteDaily = useCallback(
    (dateStr: string) => {
      setConfirmState({
        open: true,
        title: "Delete Daily Entry?",
        message: `Remove record for ${formatFriendlyDate(dateStr, true)}?`,
        okLabel: "Delete",
        onConfirm: async () => {
          setState((prev) => {
            const nextDaily = { ...prev.daily };
            delete nextDaily[dateStr];
            return { ...prev, daily: nextDaily };
          });
          setSyncStatus("syncing");
          try {
            const res = await fetch(
              `/api/daily/${encodeURIComponent(dateStr)}`,
              { method: "DELETE" }
            );
            if (res.status === 401) {
              handleUnauthorized();
              return;
            }
            if (!res.ok) throw new Error("Failed");
            setSyncStatus("synced");
          } catch {
            setSyncStatus("offline");
          }
          showToast("Daily entry removed", "🗑️");
        },
      });
    },
    [showToast, handleUnauthorized]
  );

  const handleImportState = useCallback(
    async (raw: unknown) => {
      if (!raw || typeof raw !== "object") {
        throw new Error("Invalid backup");
      }
      const parsed = raw as Partial<AppState>;
      const normalized: AppState = {
        settings: { ...DEFAULT_STATE.settings, ...(parsed.settings || {}) },
        daily:
          parsed.daily && typeof parsed.daily === "object" ? parsed.daily : {},
        episodes: Array.isArray(parsed.episodes) ? parsed.episodes : [],
      };
      setState(normalized);
      setSyncStatus("syncing");
      try {
        const res = await fetch("/api/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(normalized),
        });
        if (res.status === 401) {
          handleUnauthorized();
          return;
        }
        if (!res.ok) throw new Error("Import failed");
        const fresh = (await res.json()) as AppState;
        setState(fresh);
        setSyncStatus("synced");
      } catch {
        setSyncStatus("offline");
      }
    },
    [handleUnauthorized]
  );

  const handleRequestResetAll = useCallback(() => {
    setConfirmState({
      open: true,
      title: "Reset All Your Data?",
      message:
        "This will permanently clear all anxiety logs, panic episodes, weight records, and settings for your account.",
      okLabel: "Reset My Data",
      onConfirm: async () => {
        setState(structuredClone(DEFAULT_STATE));
        setSettingsOpen(false);
        setActiveTab("today");
        setSyncStatus("syncing");
        try {
          const res = await fetch("/api/reset", { method: "POST" });
          if (res.status === 401) {
            handleUnauthorized();
            return;
          }
          if (!res.ok) throw new Error("Failed");
          setSyncStatus("synced");
        } catch {
          setSyncStatus("offline");
        }
        showToast("Your profile data has been reset", "🗑️");
      },
    });
  }, [showToast, handleUnauthorized]);

  const handleUpdateUserName = useCallback(
    async (name: string) => {
      try {
        const res = await fetch("/api/auth/me", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name }),
        });
        if (res.status === 401) {
          handleUnauthorized();
          return;
        }
        const data = (await res.json()) as { user?: AuthUser; error?: string };
        if (!res.ok || !data.user) {
          showToast(data.error || "Could not update name", "⚠️");
          return;
        }
        setUser(data.user);
        showToast("Display name updated", "✅");
      } catch {
        showToast("Network error updating name", "⚠️");
      }
    },
    [handleUnauthorized, showToast]
  );

  const handleLogout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Ignore network errors on logout
    }
    if ("caches" in window) {
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys.map((k) => caches.open(k).then((c) => c.delete("/")))
          )
        )
        .catch(() => undefined);
    }
    setSettingsOpen(false);
    setDoctorOpen(false);
    setUser(null);
    setState(structuredClone(DEFAULT_STATE));
    setActiveTab("today");
    showToast("Signed out cleanly", "👋");
  }, [showToast]);

  const handleInstallPwa = useCallback(async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === "accepted") {
      setInstallPrompt(null);
      showToast("ShantiTrack installed!", "📲");
    }
  }, [installPrompt, showToast]);

  const switchTab = (tab: TabId) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (!user) {
    return (
      <>
        <AuthScreen
          onAuthenticated={(authUser, authState) => {
            setUser(authUser);
            setState(authState);
            setSyncStatus("synced");
            setActiveTab("today");
            showToast(`Welcome, ${authUser.name}!`, "🌿");
          }}
        />
        <div
          className={`fixed top-16 left-1/2 -translate-x-1/2 z-50 pointer-events-none transition-all duration-300 transform w-[90%] max-w-xs ${
            toast.visible
              ? "opacity-100 translate-y-0"
              : "opacity-0 -translate-y-2"
          }`}
        >
          <div className="bg-slate-900 dark:bg-sage-800 text-white text-xs font-semibold px-4 py-3 rounded-2xl shadow-lg flex items-center justify-center gap-2 text-center border border-white/10">
            <span>{toast.icon}</span>
            <span>{toast.msg}</span>
          </div>
        </div>
      </>
    );
  }

  return (
    <div className="min-h-screen max-w-[480px] mx-auto bg-sage-50 dark:bg-night-900 shadow-xl shadow-slate-300/60 dark:shadow-black/50 relative flex flex-col transition-colors duration-300">
      {/* TOP HEADER */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-night-900/90 backdrop-blur-md border-b border-sage-200/70 dark:border-night-700/80 px-4 py-3 flex items-center justify-between transition-colors duration-300">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-sage-500 to-teal-700 flex items-center justify-center shadow-sm shadow-sage-500/30 shrink-0">
            <svg
              className="w-5 h-5 text-white"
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
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-tight truncate">
                ShantiTrack
              </h1>
              <span
                title={
                  syncStatus === "synced"
                    ? "Synced with Turso DB"
                    : syncStatus === "syncing"
                    ? "Syncing..."
                    : "Offline (cached locally)"
                }
                className={`w-2 h-2 rounded-full shrink-0 ${
                  syncStatus === "synced"
                    ? "bg-emerald-500"
                    : syncStatus === "syncing"
                    ? "bg-amber-400 animate-pulse"
                    : "bg-slate-400"
                }`}
              />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate">
              {user.name}&apos;s Space
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {installPrompt && (
            <button
              type="button"
              onClick={() => void handleInstallPwa()}
              title="Install App"
              className="px-2.5 py-2 rounded-2xl bg-sage-500 text-white text-xs font-bold flex items-center gap-1 transition active:scale-95"
            >
              <span>📲</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              const nextNight = !state.settings.nightMode;
              void updateSettings({ nightMode: nextNight });
              showToast(
                nextNight ? "Night Calm Mode on" : "Day Calm Mode on",
                nextNight ? "🌙" : "☀️"
              );
            }}
            aria-label="Toggle Night Calm Mode"
            title="Night Calm Mode"
            className="px-2.5 py-2 rounded-2xl bg-sage-100/80 dark:bg-night-800 hover:bg-sage-200/70 dark:hover:bg-night-700 text-sage-700 dark:text-teal-200 text-xs font-semibold flex items-center gap-1.5 transition active:scale-95"
          >
            <span>{state.settings.nightMode ? "☀️" : "🌙"}</span>
            <span className="hidden sm:inline">
              {state.settings.nightMode ? "Day" : "Night"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Open Account & Settings"
            title="Account & Settings"
            className="w-9 h-9 rounded-2xl bg-sage-500/15 dark:bg-night-800 hover:bg-sage-500/25 dark:hover:bg-night-700 text-sage-800 dark:text-sage-200 font-extrabold text-xs flex items-center justify-center transition active:scale-95 border border-sage-200 dark:border-night-700"
          >
            {(user.name || user.email || "U").charAt(0).toUpperCase()}
          </button>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1 px-4 pt-4 pb-24 space-y-4 overflow-x-hidden">
        {activeTab === "today" && (
          <TodayTab
            userName={user.name}
            state={state}
            onUpdateDaily={updateDaily}
            onUpdateSettings={updateSettings}
            onOpenCalm={() => switchTab("calm")}
            onOpenPanicLog={() => {
              setLogSubTab("panic");
              switchTab("log");
            }}
            onOpenWeighIn={() => {
              setLogSubTab("daily");
              setLogSelectedDate(getLocalDateStr());
              setFocusWeightNonce((n) => n + 1);
              switchTab("log");
            }}
            onOpenTrends={() => switchTab("trends")}
            onShowToast={showToast}
          />
        )}

        {activeTab === "calm" && (
          <CalmTab
            userId={user.id}
            todayAnxiety={state.daily[getLocalDateStr()]?.anxiety ?? null}
            onUpdateAnxiety={async (dateStr, level) => {
              await updateDaily(dateStr, { anxiety: level });
            }}
            onOpenPanicLog={() => {
              setLogSubTab("panic");
              switchTab("log");
            }}
            onShowToast={showToast}
          />
        )}

        {activeTab === "log" && (
          <LogTab
            state={state}
            subTab={logSubTab}
            selectedDate={logSelectedDate}
            focusWeightNonce={focusWeightNonce}
            onChangeSubTab={setLogSubTab}
            onSaveEpisode={saveEpisode}
            onSaveDaily={async (dateStr, patch) => {
              await updateDaily(dateStr, patch);
              switchTab("today");
            }}
            onShowToast={showToast}
          />
        )}

        {activeTab === "trends" && (
          <TrendsTab
            state={state}
            onOpenDoctorModal={() => setDoctorOpen(true)}
            onEditDaily={(dateStr) => {
              setLogSubTab("daily");
              setLogSelectedDate(dateStr);
              switchTab("log");
            }}
            onDeleteEpisode={deleteEpisode}
            onDeleteDaily={deleteDaily}
          />
        )}
      </main>

      {/* FIXED BOTTOM NAVIGATION BAR */}
      <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] z-40 bg-white/95 dark:bg-night-900/95 backdrop-blur-md border-t border-sage-200/80 dark:border-night-700 px-2 pt-2 pb-safe transition-colors duration-300">
        <div className="grid grid-cols-4 gap-1 items-center">
          {(
            [
              {
                id: "today",
                label: "Today",
                path: "M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6",
              },
              {
                id: "calm",
                label: "Calm SOS",
                path: "M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z",
              },
              {
                id: "log",
                label: "Log",
                path: "M12 4v16m8-8H4",
              },
              {
                id: "trends",
                label: "Trends",
                path: "M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z",
              },
            ] as const
          ).map((nav) => {
            const active = activeTab === nav.id;
            return (
              <button
                key={nav.id}
                type="button"
                onClick={() => switchTab(nav.id)}
                className={`flex flex-col items-center justify-center py-1.5 rounded-2xl transition ${
                  active
                    ? "text-sage-600 dark:text-sage-300 bg-sage-100/70 dark:bg-night-800"
                    : "text-slate-400 dark:text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                }`}
              >
                <svg
                  className="w-5 h-5 mb-0.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d={nav.path}
                  />
                </svg>
                <span className="text-[11px] font-semibold">{nav.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* MODALS */}
      <SettingsModal
        open={settingsOpen}
        user={user}
        settings={state.settings}
        state={state}
        canInstallPwa={Boolean(installPrompt)}
        onInstallPwa={handleInstallPwa}
        onClose={() => setSettingsOpen(false)}
        onUpdateUserName={handleUpdateUserName}
        onLogout={handleLogout}
        onUpdateSettings={updateSettings}
        onImportState={handleImportState}
        onRequestResetAll={handleRequestResetAll}
        onShowToast={showToast}
      />

      <DoctorModal
        open={doctorOpen}
        state={state}
        onClose={() => setDoctorOpen(false)}
        onShowToast={showToast}
      />

      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        okLabel={confirmState.okLabel}
        onCancel={() =>
          setConfirmState((prev) => ({ ...prev, open: false, onConfirm: null }))
        }
        onConfirm={() => {
          const fn = confirmState.onConfirm;
          setConfirmState((prev) => ({ ...prev, open: false, onConfirm: null }));
          if (fn) fn();
        }}
      />

      {/* TOAST FEEDBACK */}
      <div
        className={`fixed top-16 left-1/2 -translate-x-1/2 z-50 pointer-events-none transition-all duration-300 transform w-[90%] max-w-xs ${
          toast.visible
            ? "opacity-100 translate-y-0"
            : "opacity-0 -translate-y-2"
        }`}
      >
        <div className="bg-slate-900 dark:bg-sage-800 text-white text-xs font-semibold px-4 py-3 rounded-2xl shadow-lg flex items-center justify-center gap-2 text-center border border-white/10">
          <span>{toast.icon}</span>
          <span>{toast.msg}</span>
        </div>
      </div>
    </div>
  );
}
