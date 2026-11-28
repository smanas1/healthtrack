export const STORAGE_KEY = "shantitrack_data_v1";

export const MOODS = [
  { id: "Calm", emoji: "😌", label: "Calm" },
  { id: "Okay", emoji: "🙂", label: "Okay" },
  { id: "Worried", emoji: "😟", label: "Worried" },
  { id: "Low", emoji: "😔", label: "Low" },
  { id: "Overwhelmed", emoji: "😣", label: "Tense" },
] as const;

export const CAFFEINE_OPTS = ["None", "1 cup", "2+ cups"] as const;
export const APPETITE_OPTS = ["Low", "Normal", "High"] as const;

export const SYMPTOM_LIST = [
  "Racing Heart",
  "Shortness of Breath",
  "Dizziness",
  "Chest Tightness",
  "Sweating/Trembling",
  "Fear of Losing Control",
  "Nausea",
  "Numbness/Tingling",
] as const;

export const TRIGGER_LIST = [
  "Poor Sleep",
  "Overthinking",
  "Stress",
  "Caffeine",
  "Crowded Place",
  "Health Worry",
  "Random/Unknown",
] as const;

export const HELPED_LIST = [
  "Breathing",
  "Grounding",
  "Cold Water",
  "Talking to Someone",
  "Rest",
  "Medicine",
] as const;

export const REASSURANCES = [
  "This feeling is temporary. A panic attack peaks and passes within minutes.",
  "Your heart is racing because of adrenaline, not because you are in danger.",
  "Drop your shoulders, unclench your jaw, and take one slow, gentle breath.",
  "You have survived every anxious moment before this one. You will get through this too.",
  "Let the wave rise and fall without fighting it. Your body knows how to settle down.",
  "Place one hand on your chest and one on your belly. Feel the steady rhythm of your breath.",
] as const;

export const GROUNDING_STEPS = [
  { count: 5, sense: "See", prompt: "Look around and name 5 things you can see right now." },
  { count: 4, sense: "Touch", prompt: "Notice 4 things you can physically feel (chair, fabric, floor, cool air)." },
  { count: 3, sense: "Hear", prompt: "Listen gently for 3 sounds near or far." },
  { count: 2, sense: "Smell", prompt: "Notice 2 subtle scents around you (or think of 2 calming scents)." },
  { count: 1, sense: "Taste", prompt: "Focus on 1 taste in your mouth, or take a small sip of water." },
] as const;
