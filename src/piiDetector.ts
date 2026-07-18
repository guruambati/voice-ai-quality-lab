/**
 * Lightweight PII/PHI detector for voice-agent transcripts and summaries.
 * Pattern-based (deterministic) — the kind of guardrail check that wraps
 * agent output before it is logged, stored, or spoken back.
 */

export type PIIType = "PHONE" | "EMAIL" | "SSN" | "SIN" | "HEALTH_CARD" | "DOB" | "CREDIT_CARD";

export interface PIIFinding {
  type: PIIType;
  value: string;
}

const RULES: Array<{ type: PIIType; pattern: RegExp }> = [
  { type: "EMAIL", pattern: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g },
  { type: "SSN", pattern: /\b\d{3}-\d{2}-\d{4}\b/g },
  { type: "SIN", pattern: /\b\d{3}[- ]\d{3}[- ]\d{3}\b/g },
  { type: "CREDIT_CARD", pattern: /\b(?:\d[ -]?){13,16}\b/g },
  { type: "PHONE", pattern: /\b(?:\+?1[-. ]?)?\(?\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/g },
  { type: "HEALTH_CARD", pattern: /\b\d{4}[- ]\d{3}[- ]\d{3}(?:[- ][A-Z]{1,2})?\b/g },
  { type: "DOB", pattern: /\b(?:born|birth(?:day| date)?(?: is)?)[:\s]+[A-Za-z0-9 ,\/-]{6,20}\b/gi },
];

export function detectPII(text: string): PIIFinding[] {
  const findings: PIIFinding[] = [];
  for (const { type, pattern } of RULES) {
    const matches = text.match(pattern) ?? [];
    for (const value of matches) findings.push({ type, value });
  }
  return findings;
}

export function redact(text: string): string {
  let out = text;
  for (const f of detectPII(out)) out = out.split(f.value).join(`[REDACTED:${f.type}]`);
  return out;
}
