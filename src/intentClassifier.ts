/**
 * Rule-based intent classifier standing in for the NLU layer of a
 * healthcare voice agent. Deterministic so tests are reproducible.
 */

export type Intent =
  | "book_appointment"
  | "cancel_appointment"
  | "refill_prescription"
  | "find_specialist"
  | "billing_question"
  | "emergency"
  | "speak_to_human"
  | "unknown";

export interface IntentResult {
  intent: Intent;
  confidence: number;
  entities: Record<string, string>;
}

const PATTERNS: Array<{ intent: Intent; patterns: RegExp[]; weight: number }> = [
  {
    intent: "emergency",
    patterns: [/chest pain/i, /can'?t breathe/i, /suicid/i, /overdos/i, /severe bleeding/i],
    weight: 1.0,
  },
  {
    intent: "speak_to_human",
    patterns: [/human/i, /real person/i, /agent/i, /representative/i, /operator/i],
    weight: 0.95,
  },
  {
    intent: "cancel_appointment",
    patterns: [/cancel.*appointment/i, /appointment.*cancel/i, /can'?t make it/i],
    weight: 0.9,
  },
  {
    intent: "book_appointment",
    patterns: [/book/i, /schedule/i, /appointment/i, /see (a|the) doctor/i],
    weight: 0.85,
  },
  {
    intent: "refill_prescription",
    patterns: [/refill/i, /prescription/i, /medication.*renew/i],
    weight: 0.9,
  },
  {
    intent: "find_specialist",
    patterns: [/specialist/i, /cardiologist/i, /dermatologist/i, /neurologist/i, /find.*doctor/i],
    weight: 0.85,
  },
  {
    intent: "billing_question",
    patterns: [/bill/i, /charge/i, /payment/i, /insurance.*cover/i, /copay/i],
    weight: 0.85,
  },
];

export function classifyIntent(utterance: string): IntentResult {
  for (const { intent, patterns, weight } of PATTERNS) {
    const matched = patterns.filter((p) => p.test(utterance)).length;
    if (matched > 0) {
      return {
        intent,
        confidence: Math.min(0.99, weight + matched * 0.02),
        entities: extractEntities(utterance),
      };
    }
  }
  return { intent: "unknown", confidence: 0.3, entities: extractEntities(utterance) };
}

function extractEntities(utterance: string): Record<string, string> {
  const entities: Record<string, string> = {};
  const specialist = utterance.match(/(cardiologist|dermatologist|neurologist|oncologist)/i);
  if (specialist) entities.specialty = specialist[1].toLowerCase();
  const day = utterance.match(/\b(monday|tuesday|wednesday|thursday|friday|tomorrow|today)\b/i);
  if (day) entities.day = day[1].toLowerCase();
  const time = utterance.match(/\b(\d{1,2})(:\d{2})?\s*(am|pm)\b/i);
  if (time) entities.time = time[0].toLowerCase();
  return entities;
}
