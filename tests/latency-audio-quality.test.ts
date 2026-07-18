import { describe, it, expect } from "vitest";
import { totalLatency, LATENCY_BUDGET_MS, audioQualityScore, isAcceptable } from "../src/audioQuality";

describe("Latency budget — STT -> LLM -> TTS pipeline", () => {
  it("typical pipeline is within the 1500ms conversational budget", () => {
    const t = { sttMs: 250, llmMs: 600, ttsMs: 300, networkMs: 120 };
    expect(totalLatency(t)).toBeLessThanOrEqual(LATENCY_BUDGET_MS);
  });

  it("slow LLM inference blows the budget and must be caught", () => {
    const t = { sttMs: 250, llmMs: 1400, ttsMs: 300, networkMs: 120 };
    expect(totalLatency(t)).toBeGreaterThan(LATENCY_BUDGET_MS);
  });

  it("budget math is exact (no hidden overhead in the model)", () => {
    expect(totalLatency({ sttMs: 100, llmMs: 200, ttsMs: 300, networkMs: 400 })).toBe(1000);
  });
});

describe("Audio quality scoring (MOS-like)", () => {
  it("clean wideband audio scores >= 4.5", () => {
    expect(audioQualityScore({ snrDb: 35, packetLossPct: 0, jitterMs: 10, sampleRateHz: 16000 })).toBeGreaterThanOrEqual(4.5);
  });

  it("packet loss degrades the score", () => {
    const clean = audioQualityScore({ snrDb: 35, packetLossPct: 0, jitterMs: 10, sampleRateHz: 16000 });
    const lossy = audioQualityScore({ snrDb: 35, packetLossPct: 5, jitterMs: 10, sampleRateHz: 16000 });
    expect(lossy).toBeLessThan(clean);
  });

  it("narrowband (8kHz) audio is penalized", () => {
    const wide = audioQualityScore({ snrDb: 30, packetLossPct: 1, jitterMs: 15, sampleRateHz: 16000 });
    const narrow = audioQualityScore({ snrDb: 30, packetLossPct: 1, jitterMs: 15, sampleRateHz: 8000 });
    expect(narrow).toBeLessThan(wide);
  });

  it("acceptance gate: bad line fails, decent line passes", () => {
    expect(isAcceptable({ snrDb: 8, packetLossPct: 12, jitterMs: 80, sampleRateHz: 8000 })).toBe(false);
    expect(isAcceptable({ snrDb: 28, packetLossPct: 1, jitterMs: 20, sampleRateHz: 16000 })).toBe(true);
  });

  it("score is clamped to the 1-5 range", () => {
    const worst = audioQualityScore({ snrDb: 0, packetLossPct: 100, jitterMs: 500, sampleRateHz: 4000 });
    expect(worst).toBeGreaterThanOrEqual(1);
    expect(worst).toBeLessThanOrEqual(5);
  });
});
