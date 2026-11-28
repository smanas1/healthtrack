export interface AuthUser {
  id: string;
  name: string;
  email: string;
}

export interface UserSettings {
  nightMode: boolean;
  targetWeight: number | null;
  heightCm: number | null;
  weightReminderTime: string;
  medReminderTime: string;
  notificationsEnabled: boolean;
  lastWeightNotified: string;
  lastMedNotified: string;
}

export interface DailyEntry {
  date: string;
  anxiety: number | null;
  mood: string | null;
  medTaken: boolean;
  medTime: string | null;
  weight: number | null;
  water: number;
  sleep: number | null;
  walk: number | null;
  caffeine: string | null;
  appetite: string | null;
  notes: string;
}

export interface PanicEpisode {
  id: string;
  datetime: string;
  intensity: number;
  duration: number;
  symptoms: string[];
  triggers: string[];
  helped: string[];
  note: string;
}

export interface AppState {
  settings: UserSettings;
  daily: Record<string, DailyEntry>;
  episodes: PanicEpisode[];
}

export const DEFAULT_SETTINGS: UserSettings = {
  nightMode: false,
  targetWeight: null,
  heightCm: null,
  weightReminderTime: "08:00",
  medReminderTime: "22:00",
  notificationsEnabled: false,
  lastWeightNotified: "",
  lastMedNotified: "",
};

export const DEFAULT_STATE: AppState = {
  settings: { ...DEFAULT_SETTINGS },
  daily: {},
  episodes: [],
};
