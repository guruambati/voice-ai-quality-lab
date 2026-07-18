/**
 * Deterministic speech-to-text simulator.
 * Models transcription degradation under accents, background noise,
 * audio quality loss, and speech rate — without any cloud STT dependency.
 */

export type Accent = "neutral" | "indian" | "scottish" | "southern-us" | "quebecois";
export type NoiseProfile = "quiet" | "office" | "street" | "hospital-waiting-room";

export interface AudioSample {
  transcript: string; // ground truth of what was spoken
  accent: Accent;
  noise: NoiseProfile;
  snrDb: number; // signal-to-noise ratio
  wordsPerMinute: number;
}

export interface STTResult {
  text: string;
  confidence: number;
  latencyMs: number;
}

const ACCENT_ERROR_RATE: Record<Accent, number> = {
  neutral: 0.02,
  "southern-us": 0.05,
  scottish: 0.09,
  indian: 0.06,
  quebecois: 0.08,
};

const NOISE_PENALTY: Record<NoiseProfile, number> = {
  quiet: 0,
  office: 0.03,
  street: 0.08,
  "hospital-waiting-room": 0.06,
};

/** Deterministic pseudo-random from string seed — reproducible test runs. */
function seededHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

const CONFUSIONS: Record<string, string> = {
  symptom: "system",
  prescription: "subscription",
  fifteen: "fifty",
  Dr: "doctor",
  cardiology: "card ology",
  appointment: "appointment", // robust word — never confused
};

export function transcribe(sample: AudioSample): STTResult {
  const words = sample.transcript.split(/\s+/);
  const baseErrorRate =
    ACCENT_ERROR_RATE[sample.accent] +
    NOISE_PENALTY[sample.noise] +
    (sample.snrDb < 10 ? 0.1 : sample.snrDb < 20 ? 0.04 : 0) +
    (sample.wordsPerMinute > 180 ? 0.05 : 0);

  const outWords = words.map((w, idx) => {
    const roll = seededHash(`${w}|${idx}`) * 0.5 + 0.05; // floor keeps ideal conditions error-free; monotonic in rate
    if (roll < baseErrorRate) {
      const stripped = w.replace(/[^a-zA-Z]/g, "");
      return CONFUSIONS[stripped] ?? scrambleWord(w, roll);
    }
    return w;
  });

  const confidence = Math.max(0.1, 1 - baseErrorRate * 2);
  const latencyMs = 120 + words.length * 18 + (sample.noise === "quiet" ? 0 : 40);
  return { text: outWords.join(" "), confidence, latencyMs };
}

function scrambleWord(word: string, roll: number): string {
  if (word.length < 4) return word;
  const i = 1 + Math.floor(roll * (word.length - 3));
  return word.slice(0, i) + word.slice(i + 1); // dropped character
}

/** Word Error Rate: (substitutions + deletions + insertions) / reference length */
export function wordErrorRate(reference: string, hypothesis: string): number {
  const ref = reference.toLowerCase().split(/\s+/);
  const hyp = hypothesis.toLowerCase().split(/\s+/);
  const d: number[][] = Array.from({ length: ref.length + 1 }, (_, i) =>
    Array.from({ length: hyp.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );
  for (let i = 1; i <= ref.length; i++) {
    for (let j = 1; j <= hyp.length; j++) {
      const cost = ref[i - 1] === hyp[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
    }
  }
  return d[ref.length][hyp.length] / ref.length;
}
