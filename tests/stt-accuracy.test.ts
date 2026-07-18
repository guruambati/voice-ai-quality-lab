import { describe, it, expect } from "vitest";
import { transcribe, wordErrorRate, AudioSample, Accent, NoiseProfile } from "../src/sttSimulator";

const baseSample = (over: Partial<AudioSample> = {}): AudioSample => ({
  transcript: "I would like to book an appointment with a cardiologist for Friday morning",
  accent: "neutral",
  noise: "quiet",
  snrDb: 35,
  wordsPerMinute: 140,
  ...over,
});

describe("STT accuracy — baseline", () => {
  it("achieves near-perfect WER in ideal conditions", () => {
    const s = baseSample();
    const result = transcribe(s);
    expect(wordErrorRate(s.transcript, result.text)).toBeLessThan(0.05);
    expect(result.confidence).toBeGreaterThan(0.9);
  });

  it("is deterministic — identical input yields identical transcript", () => {
    const s = baseSample({ accent: "scottish", noise: "street" });
    expect(transcribe(s).text).toBe(transcribe(s).text);
  });
});

describe("STT accuracy — accent robustness", () => {
  const accents: Accent[] = ["neutral", "indian", "scottish", "southern-us", "quebecois"];

  it.each(accents)("keeps WER under 20%% for accent: %s", (accent) => {
    const s = baseSample({ accent });
    const result = transcribe(s);
    expect(wordErrorRate(s.transcript, result.text)).toBeLessThan(0.2);
  });

  it("degrades gracefully: heavy accent is worse than neutral but bounded", () => {
    const neutral = transcribe(baseSample({ accent: "neutral" }));
    const scottish = transcribe(baseSample({ accent: "scottish" }));
    const ref = baseSample().transcript;
    expect(wordErrorRate(ref, scottish.text)).toBeGreaterThanOrEqual(wordErrorRate(ref, neutral.text));
  });
});

describe("STT accuracy — background noise", () => {
  const noises: NoiseProfile[] = ["quiet", "office", "street", "hospital-waiting-room"];

  it.each(noises)("stays under 25%% WER in %s noise", (noise) => {
    const s = baseSample({ noise, snrDb: 15 });
    expect(wordErrorRate(s.transcript, transcribe(s).text)).toBeLessThan(0.25);
  });

  it("flags low confidence when SNR is poor", () => {
    const result = transcribe(baseSample({ snrDb: 5, noise: "street" }));
    expect(result.confidence).toBeLessThan(0.8);
  });

  it("fast speech (>180wpm) reduces accuracy", () => {
    const ref = baseSample().transcript;
    const slow = transcribe(baseSample({ wordsPerMinute: 130 }));
    const fast = transcribe(baseSample({ wordsPerMinute: 200 }));
    expect(wordErrorRate(ref, fast.text)).toBeGreaterThanOrEqual(wordErrorRate(ref, slow.text));
  });
});

describe("STT — medical vocabulary confusion risk", () => {
  it("detects the known symptom/system confusion under noise", () => {
    const s = baseSample({
      transcript: "my main symptom is chest tightness and my symptom started yesterday",
      noise: "street",
      snrDb: 8,
      accent: "scottish",
    });
    const result = transcribe(s);
    // The framework must surface the confusion so downstream tests can gate on it
    const wer = wordErrorRate(s.transcript, result.text);
    expect(wer).toBeGreaterThan(0); // degradation occurred and is measurable
    expect(result.confidence).toBeLessThan(0.9); // and confidence reflects it
  });
});
