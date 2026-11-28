"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { GROUNDING_STEPS, REASSURANCES } from "@/lib/constants";
import { getAnxietyMeta, getLocalDateStr } from "@/lib/helpers";

interface CalmTabProps {
  userId: string;
  todayAnxiety: number | null;
  onUpdateAnxiety: (dateStr: string, level: number) => Promise<void>;
  onOpenPanicLog: () => void;
  onShowToast: (msg: string, icon?: string) => void;
}

type BreathMode = "reset" | "478" | "box";
type SoundscapeMode = "off" | "rain" | "ocean" | "drone";

interface BreathPhase {
  text: string;
  cue: string;
  secs: number;
  scale: number;
  freq: number;
}

interface SafeContact {
  name: string;
  phone: string;
}

const SAFE_CONTACT_KEY = "shantitrack_safe_contact_v1";

const PHYSICAL_RESETS = [
  {
    id: "cold",
    icon: "🧊",
    title: "Cold Dive Reflex",
    detail: "Splash cool water on your face or hold a cold glass to your cheeks for 15s.",
  },
  {
    id: "jaw",
    icon: "💆",
    title: "Drop & Unclench",
    detail: "Drop your shoulders down, unclench your jaw, and rest your tongue flat.",
  },
  {
    id: "feet",
    icon: "🦶",
    title: "Anchor Your Feet",
    detail: "Press both heels firmly into the floor and let the chair hold 100% of your weight.",
  },
] as const;

const GROUNDING_EXAMPLES = [
  "e.g. a wall, light, door, your hands, a color",
  "e.g. cool air, your shirt, the chair, the floor",
  "e.g. a fan, distant traffic, your own breathing",
  "e.g. fresh air, soap, tea, or imagine rain",
  "e.g. a sip of water or minty freshness",
] as const;

function getBreathPhases(mode: BreathMode): BreathPhase[] {
  if (mode === "reset") {
    return [
      {
        text: "Breathe In",
        cue: "Gently through your nose",
        secs: 4,
        scale: 1.28,
        freq: 396,
      },
      {
        text: "Hold Softly",
        cue: "Relax your shoulders",
        secs: 2,
        scale: 1.28,
        freq: 432,
      },
      {
        text: "Long Exhale",
        cue: "Slowly through pursed lips",
        secs: 6,
        scale: 0.78,
        freq: 324,
      },
    ];
  }
  if (mode === "box") {
    return [
      {
        text: "Breathe In",
        cue: "Steady, gentle inhale",
        secs: 4,
        scale: 1.28,
        freq: 396,
      },
      {
        text: "Hold",
        cue: "Keep jaw relaxed",
        secs: 4,
        scale: 1.28,
        freq: 440,
      },
      {
        text: "Breathe Out",
        cue: "Release tension slowly",
        secs: 4,
        scale: 0.78,
        freq: 330,
      },
      {
        text: "Rest Empty",
        cue: "Wait calmly for next breath",
        secs: 4,
        scale: 0.78,
        freq: 352,
      },
    ];
  }
  return [
    {
      text: "Breathe In",
      cue: "Quietly through your nose",
      secs: 4,
      scale: 1.28,
      freq: 396,
    },
    {
      text: "Hold",
      cue: "Let the air settle",
      secs: 7,
      scale: 1.28,
      freq: 440,
    },
    {
      text: "Breathe Out",
      cue: "Long, soothing whoosh out",
      secs: 8,
      scale: 0.78,
      freq: 330,
    },
  ];
}

function formatDuration(totalSecs: number): string {
  const m = Math.floor(totalSecs / 60);
  const s = totalSecs % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function CalmTab({
  userId,
  todayAnxiety,
  onUpdateAnxiety,
  onOpenPanicLog,
  onShowToast,
}: CalmTabProps) {
  const [breathMode, setBreathMode] = useState<BreathMode>("reset");
  const [breathRunning, setBreathRunning] = useState(false);
  const [phaseText, setPhaseText] = useState("Ready");
  const [phaseCue, setPhaseCue] = useState("Tap Start or Instant Relief below");
  const [countdown, setCountdown] = useState<string | number>("•");
  const [phaseTotalSecs, setPhaseTotalSecs] = useState(4);
  const [phaseProgress, setPhaseProgress] = useState(0);
  const [circleScale, setCircleScale] = useState(0.8);
  const [cycles, setCycles] = useState(0);
  const [sessionSecs, setSessionSecs] = useState(0);

  const [chimeEnabled, setChimeEnabled] = useState(true);
  const [hapticEnabled, setHapticEnabled] = useState(true);
  const [soundMode, setSoundMode] = useState<SoundscapeMode>("off");
  const [soundVolume, setSoundVolume] = useState(0.35);

  const [physicalDone, setPhysicalDone] = useState<Record<string, boolean>>({});
  const [reassuranceIdx, setReassuranceIdx] = useState(0);
  const [groundingCounts, setGroundingCounts] = useState<number[]>([
    0, 0, 0, 0, 0,
  ]);

  // Safe Anchor Contact (localStorage)
  const [safeContact, setSafeContact] = useState<SafeContact>({
    name: "",
    phone: "",
  });
  const [editingContact, setEditingContact] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftPhone, setDraftPhone] = useState("");

  // Post-calm check-in
  const [postAnxiety, setPostAnxiety] = useState<number>(todayAnxiety ?? 4);

  const rafRef = useRef<number | null>(null);
  const phaseIdxRef = useRef(0);
  const phaseStartMsRef = useRef(0);
  const pausedElapsedMsRef = useRef(0);
  const sessionStartMsRef = useRef(0);
  const pausedSessionMsRef = useRef(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const soundCleanupRef = useRef<(() => void) | null>(null);
  const soundGainRef = useRef<GainNode | null>(null);

  useEffect(() => {
    if (todayAnxiety !== null) setPostAnxiety(todayAnxiety);
  }, [todayAnxiety]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(`${SAFE_CONTACT_KEY}_${userId}`);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<SafeContact>;
        setSafeContact({
          name: parsed.name || "",
          phone: parsed.phone || "",
        });
      } else {
        setSafeContact({ name: "", phone: "" });
      }
    } catch {
      // Ignore storage errors
    }
  }, [userId]);

  const getAudioContext = useCallback((): AudioContext | null => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
      if (audioCtxRef.current.state === "suspended") {
        void audioCtxRef.current.resume();
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  }, []);

  const triggerHaptic = useCallback(
    (ms = 35) => {
      if (!hapticEnabled) return;
      try {
        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
          navigator.vibrate(ms);
        }
      } catch {
        // Ignore
      }
    },
    [hapticEnabled]
  );

  const playSoftChime = useCallback(
    (freq = 396) => {
      if (!chimeEnabled) return;
      const ctx = getAudioContext();
      if (!ctx) return;
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.075, now + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.9);
      } catch {
        // Ignore audio errors
      }
    },
    [chimeEnabled, getAudioContext]
  );

  const stopAmbientSound = useCallback(() => {
    if (soundCleanupRef.current) {
      soundCleanupRef.current();
      soundCleanupRef.current = null;
    }
    soundGainRef.current = null;
  }, []);

  const startAmbientSound = useCallback(
    (mode: SoundscapeMode, vol: number) => {
      stopAmbientSound();
      if (mode === "off") return;

      const ctx = getAudioContext();
      if (!ctx) return;

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.001, ctx.currentTime);
      masterGain.gain.exponentialRampToValueAtTime(
        Math.max(0.02, vol * 0.25),
        ctx.currentTime + 0.6
      );
      masterGain.connect(ctx.destination);
      soundGainRef.current = masterGain;

      if (mode === "drone") {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        osc1.type = "sine";
        osc2.type = "triangle";
        osc1.frequency.setValueAtTime(174, ctx.currentTime); // soothing low tone
        osc2.frequency.setValueAtTime(261.63, ctx.currentTime); // gentle fifth

        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(420, ctx.currentTime);

        const g2 = ctx.createGain();
        g2.gain.setValueAtTime(0.25, ctx.currentTime);

        osc1.connect(filter);
        osc2.connect(g2);
        g2.connect(filter);
        filter.connect(masterGain);

        osc1.start();
        osc2.start();

        soundCleanupRef.current = () => {
          try {
            osc1.stop();
            osc2.stop();
            osc1.disconnect();
            osc2.disconnect();
            filter.disconnect();
            masterGain.disconnect();
          } catch {
            // Ignore
          }
        };
        return;
      }

      // Soft pink/brown noise buffer for rain or ocean waves
      const bufferSize = ctx.sampleRate * 3;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.04 * white) / 1.04;
        lastOut = data[i];
        data[i] *= 2.8;
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = mode === "rain" ? "bandpass" : "lowpass";
      filter.frequency.setValueAtTime(mode === "rain" ? 900 : 380, ctx.currentTime);
      filter.Q.setValueAtTime(mode === "rain" ? 0.6 : 1.1, ctx.currentTime);

      let lfo: OscillatorNode | null = null;
      let lfoGain: GainNode | null = null;

      if (mode === "ocean") {
        lfo = ctx.createOscillator();
        lfoGain = ctx.createGain();
        lfo.frequency.setValueAtTime(0.11, ctx.currentTime); // ~9s wave swell
        lfoGain.gain.setValueAtTime(220, ctx.currentTime);
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);
        lfo.start();
      }

      source.connect(filter);
      filter.connect(masterGain);
      source.start();

      soundCleanupRef.current = () => {
        try {
          source.stop();
          source.disconnect();
          if (lfo) {
            lfo.stop();
            lfo.disconnect();
          }
          if (lfoGain) lfoGain.disconnect();
          filter.disconnect();
          masterGain.disconnect();
        } catch {
          // Ignore
        }
      };
    },
    [getAudioContext, stopAmbientSound]
  );

  useEffect(() => {
    if (soundGainRef.current && audioCtxRef.current) {
      soundGainRef.current.gain.setTargetAtTime(
        Math.max(0.01, soundVolume * 0.25),
        audioCtxRef.current.currentTime,
        0.1
      );
    }
  }, [soundVolume]);

  const stopTimer = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopTimer();
      stopAmbientSound();
    };
  }, [stopTimer, stopAmbientSound]);

  function computeOrbScale(phase: BreathPhase, progress: number): number {
    const ease = 0.5 - 0.5 * Math.cos(Math.PI * progress);
    const minScale = 0.8;
    const maxScale = 1.2;
    if (phase.text === "Breathe In") {
      return minScale + (maxScale - minScale) * ease;
    }
    if (phase.text === "Hold Softly" || phase.text === "Hold") {
      return maxScale;
    }
    if (phase.text === "Long Exhale" || phase.text === "Breathe Out") {
      return maxScale - (maxScale - minScale) * ease;
    }
    return minScale;
  }

  function resetBreathing(nextMode?: BreathMode) {
    stopTimer();
    setBreathRunning(false);
    phaseIdxRef.current = 0;
    pausedElapsedMsRef.current = 0;
    pausedSessionMsRef.current = 0;
    setCycles(0);
    setSessionSecs(0);
    setPhaseText("Ready");
    setPhaseCue("Tap Start when you are ready");
    setCountdown("•");
    setPhaseProgress(0);
    setCircleScale(0.8);
    if (nextMode) setBreathMode(nextMode);
  }

  function startBreathingSession(modeToRun: BreathMode = breathMode) {
    stopTimer();
    const phases = getBreathPhases(modeToRun);
    const now = performance.now();

    if (pausedElapsedMsRef.current <= 0 && pausedSessionMsRef.current <= 0) {
      phaseIdxRef.current = 0;
      phaseStartMsRef.current = now;
      sessionStartMsRef.current = now;
      playSoftChime(phases[0].freq);
      triggerHaptic(35);
      setPhaseText(phases[0].text);
      setPhaseCue(phases[0].cue);
      setPhaseTotalSecs(phases[0].secs);
      setCountdown(phases[0].secs);
      setPhaseProgress(0);
      setCircleScale(computeOrbScale(phases[0], 0));
    } else {
      phaseStartMsRef.current = now - pausedElapsedMsRef.current;
      sessionStartMsRef.current = now - pausedSessionMsRef.current;
      const current = phases[phaseIdxRef.current];
      setPhaseText(current.text);
      setPhaseCue(current.cue);
      setPhaseTotalSecs(current.secs);
    }

    setBreathRunning(true);

    const tick = (frameNow: number) => {
      const list = getBreathPhases(modeToRun);
      let phase = list[phaseIdxRef.current];
      let phaseDurationMs = phase.secs * 1000;
      let elapsedMs = frameNow - phaseStartMsRef.current;

      while (elapsedMs >= phaseDurationMs) {
        phaseStartMsRef.current += phaseDurationMs;
        elapsedMs -= phaseDurationMs;
        phaseIdxRef.current = (phaseIdxRef.current + 1) % list.length;
        if (phaseIdxRef.current === 0) {
          setCycles((c) => c + 1);
        }
        phase = list[phaseIdxRef.current];
        phaseDurationMs = phase.secs * 1000;
        playSoftChime(phase.freq);
        triggerHaptic(35);
        setPhaseText(phase.text);
        setPhaseCue(phase.cue);
        setPhaseTotalSecs(phase.secs);
      }

      const progress = Math.min(1, Math.max(0, elapsedMs / phaseDurationMs));
      const remainingSecs = Math.max(
        1,
        Math.ceil((phaseDurationMs - elapsedMs) / 1000)
      );

      setPhaseProgress(progress);
      setCountdown(remainingSecs);
      setCircleScale(computeOrbScale(phase, progress));
      setSessionSecs(
        Math.floor((frameNow - sessionStartMsRef.current) / 1000)
      );

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }

  function handleStartOrPause() {
    if (breathRunning) {
      const now = performance.now();
      pausedElapsedMsRef.current = Math.max(0, now - phaseStartMsRef.current);
      pausedSessionMsRef.current = Math.max(
        0,
        now - sessionStartMsRef.current
      );
      stopTimer();
      setBreathRunning(false);
      return;
    }
    startBreathingSession(breathMode);
  }

  function handleInstantSosRelief() {
    setBreathMode("reset");
    phaseIdxRef.current = 0;
    pausedElapsedMsRef.current = 0;
    pausedSessionMsRef.current = 0;
    setCycles(0);
    setSessionSecs(0);
    if (soundMode === "off") {
      setSoundMode("rain");
      startAmbientSound("rain", soundVolume);
    }
    startBreathingSession("reset");
    onShowToast("Follow the circle — you are safe", "🫧");
  }

  function handleSelectSound(mode: SoundscapeMode) {
    setSoundMode(mode);
    startAmbientSound(mode, soundVolume);
  }

  // Grounding helpers
  const completedSteps = groundingCounts.filter(
    (cnt, idx) => cnt >= GROUNDING_STEPS[idx].count
  ).length;

  function handleStepTap(idx: number) {
    const target = GROUNDING_STEPS[idx].count;
    const next = [...groundingCounts];
    if (next[idx] >= target) {
      next[idx] = 0;
    } else {
      next[idx] = Math.min(target, next[idx] + 1);
    }
    setGroundingCounts(next);
    triggerHaptic(18);
    if (
      next.every((c, i) => c >= GROUNDING_STEPS[i].count) &&
      next[idx] === target
    ) {
      onShowToast("5-4-3-2-1 complete. Notice your steady breath.", "🌿");
    }
  }

  function handleCompleteStepAll(idx: number, e: React.MouseEvent) {
    e.stopPropagation();
    const target = GROUNDING_STEPS[idx].count;
    const next = [...groundingCounts];
    next[idx] = next[idx] >= target ? 0 : target;
    setGroundingCounts(next);
    triggerHaptic(20);
    if (
      next.every((c, i) => c >= GROUNDING_STEPS[i].count) &&
      next[idx] === target
    ) {
      onShowToast("5-4-3-2-1 complete. Notice your steady breath.", "🌿");
    }
  }

  function saveSafeContact(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = {
      name: draftName.trim(),
      phone: draftPhone.trim(),
    };
    setSafeContact(cleaned);
    try {
      localStorage.setItem(
        `${SAFE_CONTACT_KEY}_${userId}`,
        JSON.stringify(cleaned)
      );
    } catch {
      // Ignore
    }
    setEditingContact(false);
    onShowToast("Safe anchor contact saved", "💚");
  }

  const ringRadius = 98;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - phaseProgress);
  const postMeta = getAnxietyMeta(postAnxiety);

  return (
    <section className="view-section space-y-4">
      {/* TOP SOS HERO BANNER */}
      <div className="rounded-3xl bg-gradient-to-br from-sage-500 via-[#3F6D50] to-teal-700 dark:from-teal-900 dark:via-sage-900 dark:to-night-800 text-white p-5 shadow-lg shadow-sage-500/20 dark:shadow-black/40 space-y-3.5 relative overflow-hidden">
        <div className="absolute -right-8 -top-8 w-32 h-32 rounded-full bg-white/10 pointer-events-none" />
        <div className="relative z-10 flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-bold tracking-wide">
              🫧 Calm &amp; Panic SOS
            </span>
            <h2 className="text-xl font-extrabold tracking-tight mt-1.5">
              You are safe right now.
            </h2>
            <p className="text-xs text-sage-100/90 mt-0.5 leading-relaxed">
              Panic rises like a wave and always comes down. Let&apos;s slow
              your body together.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleInstantSosRelief}
          className="relative z-10 w-full py-3 px-4 rounded-2xl bg-white text-sage-700 hover:bg-sage-50 font-extrabold text-sm shadow-sm flex items-center justify-center gap-2 active:scale-[0.99] transition"
        >
          <span>🌬️</span>
          <span>
            {breathRunning
              ? "Restart Instant Panic Relief (4-2-6 + Rain)"
              : "Start Instant Relief (1-Tap Breath + Rain)"}
          </span>
        </button>
      </div>

      {/* GUIDED BREATHING VISUALIZER */}
      <div className="bg-white dark:bg-night-800 rounded-3xl p-5 border border-sage-200/80 dark:border-night-700 shadow-xs space-y-4">
        {/* Mode Selector */}
        <div className="grid grid-cols-3 gap-1 bg-sage-100/90 dark:bg-night-900 p-1 rounded-2xl">
          {(
            [
              { id: "reset", label: "⚡ 4-2-6 SOS" },
              { id: "478", label: "🌿 4-7-8" },
              { id: "box", label: "📦 Box 4-4" },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => resetBreathing(m.id)}
              className={`py-2 px-1.5 rounded-xl text-[11px] font-bold transition ${
                breathMode === m.id
                  ? "bg-white dark:bg-night-700 text-sage-700 dark:text-sage-200 shadow-xs"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Breathing Orb + SVG Phase Arc */}
        <div className="relative h-60 flex items-center justify-center my-1">
          {/* Ambient glow halo */}
          <div
            className="absolute w-40 h-40 rounded-full bg-sage-300/25 dark:bg-teal-400/15 blur-xl pointer-events-none"
            style={{
              transform: `scale(${circleScale * 1.06})`,
            }}
          />

          {/* Outer SVG Phase Progress Ring (60fps clock-synced) */}
          <svg
            className="w-56 h-56 -rotate-90 absolute pointer-events-none"
            viewBox="0 0 224 224"
          >
            <circle
              cx="112"
              cy="112"
              r={ringRadius}
              fill="none"
              strokeWidth="3"
              strokeDasharray="6 6"
              className="stroke-sage-200 dark:stroke-night-600"
            />
            <circle
              cx="112"
              cy="112"
              r={ringRadius}
              fill="none"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={
                breathRunning || pausedElapsedMsRef.current > 0
                  ? ringOffset
                  : ringCircumference
              }
              className="stroke-sage-500 dark:stroke-teal-400"
            />
          </svg>

          {/* Animated Center Orb */}
          <div
            id="breath-circle"
            onClick={handleStartOrPause}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleStartOrPause();
              }
            }}
            className="w-32 h-32 rounded-full bg-gradient-to-br from-sage-400 via-sage-500 to-teal-600 dark:from-sage-500 dark:to-teal-700 shadow-xl shadow-sage-500/30 flex flex-col items-center justify-center text-white text-center px-3 cursor-pointer select-none outline-none focus-visible:ring-4 focus-visible:ring-sage-300/60"
            style={{
              transform: `scale(${circleScale})`,
              transition: breathRunning ? "none" : "transform 300ms ease-out",
            }}
          >
            <span className="text-xs font-bold tracking-wide uppercase opacity-95">
              {phaseText}
            </span>
            <span className="text-4xl font-extrabold leading-none my-1">
              {countdown}
            </span>
            <span className="text-[10px] font-medium text-white/85 leading-tight max-w-[100px]">
              {breathRunning ? `${phaseTotalSecs}s pace` : "Tap orb"}
            </span>
          </div>
        </div>

        {/* Live Instruction Cue */}
        <p className="text-center text-xs font-semibold text-sage-700 dark:text-sage-300 -mt-1">
          {phaseCue}
        </p>

        {/* Stats Row */}
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1 pt-1 border-t border-sage-100 dark:border-night-700/70">
          <span>
            {breathMode === "reset"
              ? "In 4s · Soft Hold 2s · Out 6s"
              : breathMode === "box"
              ? "In 4s · Hold 4s · Out 4s · Rest 4s"
              : "In 4s · Hold 7s · Out 8s"}
          </span>
          <div className="flex items-center gap-3 font-bold text-sage-700 dark:text-sage-300">
            <span>⏱ {formatDuration(sessionSecs)}</span>
            <span>Cycles: {cycles}</span>
          </div>
        </div>

        {/* Start / Pause / Reset + Audio/Haptic Toggles */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleStartOrPause}
            className="flex-1 py-3 px-4 rounded-2xl bg-sage-500 hover:bg-sage-600 active:scale-[0.99] text-white font-bold text-sm shadow-sm shadow-sage-500/25 transition"
          >
            {breathRunning
              ? "Pause"
              : pausedElapsedMsRef.current > 0
              ? "Resume Breathing"
              : "Start Breathing"}
          </button>
          <button
            type="button"
            onClick={() => resetBreathing()}
            className="py-3 px-3.5 rounded-2xl bg-slate-100 dark:bg-night-700 hover:bg-slate-200 dark:hover:bg-night-600 text-slate-700 dark:text-slate-200 font-bold text-xs transition active:scale-95"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !chimeEnabled;
              setChimeEnabled(next);
              if (next) playSoftChime(440);
            }}
            title="Toggle Phase Chime"
            className={`py-3 px-3 rounded-2xl border text-xs font-bold transition active:scale-95 ${
              chimeEnabled
                ? "bg-sage-50 dark:bg-night-900 border-sage-300 dark:border-night-600 text-sage-700 dark:text-sage-300"
                : "bg-slate-100 dark:bg-night-700 border-transparent text-slate-400"
            }`}
          >
            {chimeEnabled ? "🔔" : "🔕"}
          </button>
          <button
            type="button"
            onClick={() => setHapticEnabled((h) => !h)}
            title="Toggle Gentle Vibration"
            className={`py-3 px-3 rounded-2xl border text-xs font-bold transition active:scale-95 ${
              hapticEnabled
                ? "bg-sage-50 dark:bg-night-900 border-sage-300 dark:border-night-600 text-sage-700 dark:text-sage-300"
                : "bg-slate-100 dark:bg-night-700 border-transparent text-slate-400"
            }`}
          >
            📳
          </button>
        </div>

        {/* Built-in Offline Calming Soundscape */}
        <div className="p-3 rounded-2xl bg-sage-50/80 dark:bg-night-900/60 border border-sage-200/70 dark:border-night-700 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
              🎧 Calming Background Sound
            </span>
            <span className="text-[10px] text-slate-400">Works offline</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                { id: "off", label: "🔇 Off" },
                { id: "rain", label: "🌧️ Rain" },
                { id: "ocean", label: "🌊 Ocean" },
                { id: "drone", label: "🎵 432Hz" },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => handleSelectSound(s.id)}
                className={`py-1.5 px-1 rounded-xl text-[11px] font-bold border transition active:scale-95 ${
                  soundMode === s.id
                    ? "bg-sage-500 border-sage-500 text-white shadow-xs"
                    : "bg-white dark:bg-night-800 border-sage-200/70 dark:border-night-700 text-slate-600 dark:text-slate-300"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          {soundMode !== "off" && (
            <div className="flex items-center gap-2.5 pt-0.5">
              <span className="text-[10px] font-semibold text-slate-400">
                Vol
              </span>
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={soundVolume}
                onChange={(e) => setSoundVolume(Number(e.target.value))}
                className="calm-slider flex-1 bg-sage-200 dark:bg-night-700"
              />
            </div>
          )}
        </div>
      </div>

      {/* 60-SECOND PHYSICAL VAGUS RESET */}
      <div className="bg-white dark:bg-night-800 rounded-3xl p-4 sm:p-5 border border-sage-200/80 dark:border-night-700 shadow-xs space-y-3">
        <div>
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
            60-Second Body Reset
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Tap each physical cue to calm your nervous system fast
          </p>
        </div>

        <div className="space-y-2">
          {PHYSICAL_RESETS.map((item) => {
            const done = Boolean(physicalDone[item.id]);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setPhysicalDone((prev) => ({
                    ...prev,
                    [item.id]: !prev[item.id],
                  }));
                  triggerHaptic(20);
                }}
                className={`w-full text-left p-3 rounded-2xl border flex items-start gap-3 transition active:scale-[0.99] ${
                  done
                    ? "bg-sage-100/80 dark:bg-sage-900/40 border-sage-400 dark:border-sage-600"
                    : "bg-sage-50/70 dark:bg-night-900/60 border-sage-200/70 dark:border-night-700"
                }`}
              >
                <span className="w-8 h-8 rounded-xl bg-white dark:bg-night-800 flex items-center justify-center text-base shrink-0 shadow-2xs">
                  {done ? "✓" : item.icon}
                </span>
                <div className="flex-1 min-w-0">
                  <p
                    className={`text-xs font-bold ${
                      done
                        ? "line-through text-sage-700 dark:text-sage-300"
                        : "text-slate-800 dark:text-slate-100"
                    }`}
                  >
                    {item.title}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    {item.detail}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* INTERACTIVE 5-4-3-2-1 GROUNDING EXERCISE */}
      <div className="bg-white dark:bg-night-800 rounded-3xl p-5 border border-sage-200/80 dark:border-night-700 shadow-xs space-y-3.5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              5-4-3-2-1 Grounding
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Tap once for each item you notice ({completedSteps}/5 done)
            </p>
          </div>
          <button
            type="button"
            onClick={() => setGroundingCounts([0, 0, 0, 0, 0])}
            className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-night-700 text-slate-600 dark:text-slate-300 text-xs font-bold active:scale-95 transition"
          >
            Reset
          </button>
        </div>

        <div className="w-full h-2 bg-sage-100 dark:bg-night-700 rounded-full overflow-hidden">
          <div
            className="h-full bg-sage-500 dark:bg-sage-400 rounded-full transition-all duration-300"
            style={{ width: `${(completedSteps / 5) * 100}%` }}
          />
        </div>

        <div className="space-y-2">
          {GROUNDING_STEPS.map((step, i) => {
            const count = groundingCounts[i];
            const checked = count >= step.count;
            return (
              <div
                key={step.count}
                onClick={() => handleStepTap(i)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleStepTap(i);
                  }
                }}
                className={`w-full text-left p-3 rounded-2xl border flex items-start gap-3 transition active:scale-[0.99] cursor-pointer ${
                  checked
                    ? "bg-sage-100/80 dark:bg-sage-900/40 border-sage-400 dark:border-sage-600"
                    : "bg-sage-50/70 dark:bg-night-900/60 border-sage-200/70 dark:border-night-700 hover:bg-sage-100/40"
                }`}
              >
                <button
                  type="button"
                  onClick={(e) => handleCompleteStepAll(i, e)}
                  title="Mark whole step done"
                  className={`w-7 h-7 rounded-xl flex items-center justify-center font-extrabold text-xs shrink-0 mt-0.5 transition ${
                    checked
                      ? "bg-sage-500 text-white"
                      : "bg-white dark:bg-night-800 text-sage-700 dark:text-sage-300 border border-sage-200 dark:border-night-600"
                  }`}
                >
                  {checked ? "✓" : `${count}/${step.count}`}
                </button>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p
                      className={`text-xs font-bold ${
                        checked
                          ? "line-through text-sage-700 dark:text-sage-300"
                          : "text-slate-800 dark:text-slate-100"
                      }`}
                    >
                      {step.count} Things You Can {step.sense}
                    </p>
                    {/* Progress dots per item */}
                    <div className="flex items-center gap-1 shrink-0">
                      {Array.from({ length: step.count }).map((_, dotIdx) => (
                        <span
                          key={dotIdx}
                          className={`w-2 h-2 rounded-full transition-colors ${
                            dotIdx < count
                              ? "bg-sage-500 dark:bg-sage-400"
                              : "bg-sage-200 dark:bg-night-700"
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    {step.prompt}{" "}
                    <span className="italic opacity-80">
                      ({GROUNDING_EXAMPLES[i]})
                    </span>
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* REASSURANCE CARDS */}
      <div className="bg-gradient-to-br from-sage-100/90 to-teal-50 dark:from-night-800 dark:to-night-800 rounded-3xl p-5 border border-sage-200 dark:border-night-700 space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-sage-700 dark:text-sage-300">
            Gentle Reminder
          </span>
          <span className="text-xs font-semibold text-sage-600 dark:text-slate-400">
            {reassuranceIdx + 1} / {REASSURANCES.length}
          </span>
        </div>

        <p className="text-base font-semibold text-slate-800 dark:text-slate-100 leading-relaxed min-h-[4.5rem] flex items-center">
          {REASSURANCES[reassuranceIdx]}
        </p>

        <div className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-1.5">
            {REASSURANCES.map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Reminder ${idx + 1}`}
                onClick={() => setReassuranceIdx(idx)}
                className={`h-1.5 rounded-full transition-all ${
                  idx === reassuranceIdx
                    ? "w-5 bg-sage-500"
                    : "w-1.5 bg-sage-300 dark:bg-night-600"
                }`}
              />
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setReassuranceIdx(
                  (i) => (i - 1 + REASSURANCES.length) % REASSURANCES.length
                )
              }
              className="px-3 py-1.5 rounded-xl bg-white/80 dark:bg-night-700 text-slate-700 dark:text-slate-200 text-xs font-bold border border-sage-200/70 dark:border-night-600 active:scale-95 transition"
            >
              Prev
            </button>
            <button
              type="button"
              onClick={() =>
                setReassuranceIdx((i) => (i + 1) % REASSURANCES.length)
              }
              className="px-3.5 py-1.5 rounded-xl bg-sage-500 text-white text-xs font-bold active:scale-95 transition"
            >
              Next →
            </button>
          </div>
        </div>
      </div>

      {/* TRUSTED SAFE ANCHOR CONTACT */}
      <div className="bg-white dark:bg-night-800 rounded-3xl p-4 sm:p-5 border border-sage-200/80 dark:border-night-700 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              💚 Safe Person Shortcut
            </h3>
            <p className="text-[11px] text-slate-400">
              1-tap call or message someone you trust
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDraftName(safeContact.name);
              setDraftPhone(safeContact.phone);
              setEditingContact((v) => !v);
            }}
            className="text-xs font-bold text-sage-600 dark:text-sage-300 hover:underline"
          >
            {editingContact
              ? "Cancel"
              : safeContact.phone
              ? "Edit"
              : "+ Add Contact"}
          </button>
        </div>

        {editingContact ? (
          <form onSubmit={saveSafeContact} className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Name (e.g. Mom, Dr. Ali)"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="px-3 py-2 rounded-xl bg-sage-50 dark:bg-night-900 border border-sage-200 dark:border-night-700 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sage-500"
              />
              <input
                type="tel"
                placeholder="Phone number"
                value={draftPhone}
                onChange={(e) => setDraftPhone(e.target.value)}
                className="px-3 py-2 rounded-xl bg-sage-50 dark:bg-night-900 border border-sage-200 dark:border-night-700 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sage-500"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2 rounded-xl bg-sage-500 text-white text-xs font-bold"
            >
              Save Safe Contact
            </button>
          </form>
        ) : safeContact.phone ? (
          <div className="flex items-center gap-2">
            <a
              href={`tel:${safeContact.phone}`}
              className="flex-1 py-2.5 px-3 rounded-2xl bg-sage-500 hover:bg-sage-600 text-white text-xs font-bold text-center transition active:scale-[0.99]"
            >
              📞 Call {safeContact.name || safeContact.phone}
            </a>
            <a
              href={`sms:${safeContact.phone}?body=${encodeURIComponent(
                "Hey, I'm feeling anxious right now and could use a quick reassuring chat."
              )}`}
              className="flex-1 py-2.5 px-3 rounded-2xl bg-sage-100 dark:bg-night-700 text-sage-800 dark:text-sage-200 text-xs font-bold text-center transition active:scale-[0.99]"
            >
              💬 Quick Text
            </a>
          </div>
        ) : (
          <p className="text-[11px] text-slate-400">
            Save a trusted friend, family member, or doctor&apos;s number here
            for instant reach-out during tough moments.
          </p>
        )}
      </div>

      {/* POST-CALM CHECK-IN & LOG EPISODE */}
      <div className="bg-white dark:bg-night-800 rounded-3xl p-4 sm:p-5 border border-sage-200/80 dark:border-night-700 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              How do you feel now?
            </h3>
            <p className="text-[11px] text-slate-400">
              Update today&apos;s anxiety or log this wave
            </p>
          </div>
          <span
            className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${postMeta.badgeClass}`}
          >
            {postMeta.label}
          </span>
        </div>

        <input
          type="range"
          min={1}
          max={10}
          value={postAnxiety}
          onChange={(e) => setPostAnxiety(Number(e.target.value))}
          className="calm-slider w-full bg-gradient-to-r from-sage-200 via-teal-200 to-amber-200 dark:from-sage-900 dark:via-teal-900 dark:to-amber-900/60"
        />

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              void onUpdateAnxiety(getLocalDateStr(), postAnxiety);
              onShowToast(`Anxiety updated to ${postAnxiety}/10`, "🌿");
            }}
            className="py-2.5 px-3 rounded-2xl bg-sage-500 hover:bg-sage-600 text-white text-xs font-bold transition active:scale-95"
          >
            Save Current Feeling
          </button>
          <button
            type="button"
            onClick={onOpenPanicLog}
            className="py-2.5 px-3 rounded-2xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700/40 text-amber-800 dark:text-amber-200 text-xs font-bold transition active:scale-95"
          >
            📝 Log Episode Details
          </button>
        </div>
      </div>
    </section>
  );
}
