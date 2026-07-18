/**
 * Audio quality scoring + latency budget model for a voice pipeline:
 * STT -> NLU/LLM -> TTS. Produces the metrics a real observability
 * stack would emit, in deterministic form for testing.
 */

export interface PipelineTimings {
  sttMs: number;
  llmMs: number;
  ttsMs: number;
  networkMs: number;
}

export interface QualityInputs {
  snrDb: number; // signal-to-noise ratio
  packetLossPct: number; // 0-100
  jitterMs: number;
  sampleRateHz: number;
}

/** End-to-end voice response latency. Budget for natural conversation: <= 1500ms. */
export function totalLatency(t: PipelineTimings): number {
  return t.sttMs + t.llmMs + t.ttsMs + t.networkMs;
}

export const LATENCY_BUDGET_MS = 1500;

/**
 * MOS-like score on a 1-5 scale (Mean Opinion Score analogue).
 * >= 4.0 good, 3.0-4.0 acceptable, < 3.0 fail.
 */
export function audioQualityScore(q: QualityInputs): number {
  let score = 5;
  if (q.snrDb < 30) score -= (30 - q.snrDb) * 0.05;
  score -= q.packetLossPct * 0.15;
  if (q.jitterMs > 30) score -= (q.jitterMs - 30) * 0.02;
  if (q.sampleRateHz < 16000) score -= 1.0;
  return Math.max(1, Math.min(5, Number(score.toFixed(2))));
}

export function isAcceptable(q: QualityInputs): boolean {
  return audioQualityScore(q) >= 3.0;
}
