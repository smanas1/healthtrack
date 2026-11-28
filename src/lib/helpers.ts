import type { DailyEntry, PanicEpisode } from "@/lib/types";

export function getLocalDateStr(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const da = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${da}`;
}

export function getLocalDateTimeInput(d = new Date()): string {
  const datePart = getLocalDateStr(d);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${datePart}T${hh}:${mm}`;
}

export function formatFriendlyDate(dateStr: string, includeYear = false): string {
  const [y, m, da] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, da);
  const opts: Intl.DateTimeFormatOptions = {
    weekday: "short",
    month: "short",
    day: "numeric",
  };
  if (includeYear) opts.year = "numeric";
  return dt.toLocaleDateString("en-US", opts);
}

export function formatFriendlyDateTime(isoLocal: string): string {
  if (!isoLocal) return "";
  const dt = new Date(isoLocal);
  if (Number.isNaN(dt.getTime())) return isoLocal;
  return dt.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function getAnxietyMeta(level: number | null | undefined): {
  label: string;
  badgeClass: string;
} {
  const v = Number(level);
  if (!v || Number.isNaN(v)) {
    return {
      label: "Not set",
      badgeClass:
        "bg-slate-100 text-slate-600 dark:bg-night-700 dark:text-slate-300",
    };
  }
  if (v <= 3) {
    return {
      label: `${v}/10 · Calm`,
      badgeClass:
        "bg-sage-100 text-sage-700 dark:bg-sage-900/60 dark:text-sage-200",
    };
  }
  if (v <= 5) {
    return {
      label: `${v}/10 · Mild`,
      badgeClass:
        "bg-teal-100 text-teal-800 dark:bg-teal-900/50 dark:text-teal-200",
    };
  }
  if (v <= 7) {
    return {
      label: `${v}/10 · Moderate`,
      badgeClass:
        "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200",
    };
  }
  return {
    label: `${v}/10 · High`,
    badgeClass:
      "bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-200",
  };
}

export function createEmptyDaily(dateStr: string): DailyEntry {
  return {
    date: dateStr,
    anxiety: null,
    mood: null,
    medTaken: false,
    medTime: null,
    weight: null,
    water: 0,
    sleep: null,
    walk: null,
    caffeine: null,
    appetite: null,
    notes: "",
  };
}

export function getSortedDaily(daily: Record<string, DailyEntry>): DailyEntry[] {
  return Object.values(daily).sort((a, b) => a.date.localeCompare(b.date));
}

export function calculateStreak(daily: Record<string, DailyEntry>): number {
  const activeDates = new Set(
    Object.keys(daily).filter((d) => {
      const e = daily[d];
      return (
        e &&
        (e.anxiety !== null ||
          e.weight !== null ||
          e.mood !== null ||
          e.medTaken ||
          e.water > 0)
      );
    })
  );
  if (activeDates.size === 0) return 0;

  const now = new Date();
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!activeDates.has(getLocalDateStr(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!activeDates.has(getLocalDateStr(cursor))) return 0;
  }

  let streak = 0;
  while (activeDates.has(getLocalDateStr(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function getCutoffStr(range: "7" | "30" | "all"): string | null {
  if (range === "all") return null;
  const d = new Date();
  d.setDate(d.getDate() - (Number(range) - 1));
  return getLocalDateStr(d);
}

export function countFrequencies(
  episodes: PanicEpisode[],
  field: "symptoms" | "triggers" | "helped"
): [string, number][] {
  const map: Record<string, number> = {};
  for (const ep of episodes) {
    for (const item of ep[field] || []) {
      map[item] = (map[item] || 0) + 1;
    }
  }
  return Object.entries(map)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
}

export function generateDoctorSummary(
  daily: Record<string, DailyEntry>,
  episodes: PanicEpisode[]
): string {
  const cutoff30 = getCutoffStr("30") || "";
  const daily30 = getSortedDaily(daily).filter((e) => e.date >= cutoff30);
  const eps30 = episodes.filter(
    (ep) => (ep.datetime || "").slice(0, 10) >= cutoff30
  );

  const weights = daily30.filter(
    (e) => e.weight !== null && !Number.isNaN(e.weight)
  );
  let weightLine = "No weight recorded in last 30 days.";
  if (weights.length === 1) {
    weightLine = `${Number(weights[0].weight).toFixed(1)} kg (1 entry)`;
  } else if (weights.length > 1) {
    const first = Number(weights[0].weight);
    const last = Number(weights[weights.length - 1].weight);
    const diff = last - first;
    weightLine = `${last.toFixed(1)} kg (${diff > 0 ? "+" : ""}${diff.toFixed(
      1
    )} kg change from ${first.toFixed(1)} kg)`;
  }

  const anxList = daily30.filter((e) => e.anxiety !== null);
  const avgAnx = anxList.length
    ? `${(
        anxList.reduce((s, e) => s + Number(e.anxiety), 0) / anxList.length
      ).toFixed(1)} / 10`
    : "Not recorded";

  const medDays = daily30.filter((e) => e.medTaken).length;
  const medPct = daily30.length
    ? `${Math.round((medDays / daily30.length) * 100)}% (${medDays}/${
        daily30.length
      } logged days)`
    : "No check-ins yet";

  const topTriggers =
    countFrequencies(eps30, "triggers")
      .map(([k, v]) => `${k} (${v}x)`)
      .join(", ") || "None logged";
  const topSymptoms =
    countFrequencies(eps30, "symptoms")
      .map(([k, v]) => `${k} (${v}x)`)
      .join(", ") || "None logged";
  const topHelped =
    countFrequencies(eps30, "helped")
      .map(([k, v]) => `${k} (${v}x)`)
      .join(", ") || "None logged";

  const sleepList = daily30.filter((e) => e.sleep !== null);
  const avgSleep = sleepList.length
    ? `${(
        sleepList.reduce((s, e) => s + Number(e.sleep), 0) / sleepList.length
      ).toFixed(1)} hrs/night`
    : "Not recorded";

  return [
    "SHANTITRACK — 30-DAY HEALTH & ANXIETY SUMMARY",
    `Generated: ${new Date().toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    })}`,
    "----------------------------------------",
    `• Weight: ${weightLine}`,
    `• Average Daily Anxiety: ${avgAnx}`,
    `• Panic / Anxiety Episodes: ${eps30.length} episode(s)`,
    `• Top Triggers: ${topTriggers}`,
    `• Common Symptoms: ${topSymptoms}`,
    `• What Helped Most: ${topHelped}`,
    `• Medication Consistency: ${medPct}`,
    `• Average Sleep: ${avgSleep}`,
    "----------------------------------------",
    "Shared via ShantiTrack personal health log.",
  ].join("\n");
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
}

export function downloadRecurringIcs(opts: {
  timeStr: string;
  summary: string;
  description: string;
  filename: string;
}): void {
  const [hours, minutes] = (opts.timeStr || "08:00").split(":").map(Number);
  const start = new Date();
  start.setHours(hours, minutes, 0, 0);
  if (start < new Date()) start.setDate(start.getDate() + 1);
  const end = new Date(start.getTime() + 10 * 60 * 1000);

  const fmtLocal = (d: Date) => {
    const y = d.getFullYear();
    const mo = String(d.getMonth() + 1).padStart(2, "0");
    const da = String(d.getDate()).padStart(2, "0");
    const ho = String(d.getHours()).padStart(2, "0");
    const mi = String(d.getMinutes()).padStart(2, "0");
    return `${y}${mo}${da}T${ho}${mi}00`;
  };

  const nowUtc =
    new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ShantiTrack//Daily Health Reminder//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:shantitrack-${Date.now()}@shantitrack.local`,
    `DTSTAMP:${nowUtc}`,
    `DTSTART:${fmtLocal(start)}`,
    `DTEND:${fmtLocal(end)}`,
    "RRULE:FREQ=DAILY",
    `SUMMARY:${opts.summary}`,
    `DESCRIPTION:${opts.description}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT0M",
    "ACTION:DISPLAY",
    `DESCRIPTION:${opts.summary}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = opts.filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
