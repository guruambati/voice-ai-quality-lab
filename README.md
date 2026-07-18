# voice-ai-quality-lab

Quality engineering framework for **Voice AI agents** — the testing problems that don't exist in text-based LLM QA: speech recognition degradation, barge-in, latency budgets, audio quality, and voice-specific hallucination.

Built in **TypeScript + Vitest**, fully deterministic, **zero paid API dependencies** — the voice pipeline (STT → NLU → dialog manager → TTS) is simulated with realistic degradation models so every test is reproducible in CI.

[![Voice AI Quality CI](https://github.com/guruambati/voice-ai-quality-lab/actions/workflows/ci.yml/badge.svg)](https://github.com/guruambati/voice-ai-quality-lab/actions/workflows/ci.yml)

## What this tests

| Area | Suite | What it validates |
|---|---|---|
| **STT accuracy** | `stt-accuracy.test.ts` | Word Error Rate (WER) baselines; accent robustness (5 accent profiles); background-noise degradation (office / street / hospital waiting room); SNR and speech-rate impact; medical-vocabulary confusion (symptom→system, fifteen→fifty) |
| **Intent accuracy** | `intent-accuracy.test.ts` | 8-intent healthcare NLU; emergency detection takes priority over all other intents; entity extraction (specialty, day, time); low-confidence handling |
| **Conversation completion** | `conversation-flow.test.ts` | Multi-turn slot filling; single-turn completion; slot-filling continuation vs. intent switching; escalation after repeated misunderstanding |
| **Barge-in / interruption** | `conversation-flow.test.ts` | User interrupting agent mid-utterance; mid-flow intent switches without state corruption |
| **Escalation to human** | `conversation-flow.test.ts` | Emergency → immediate transfer + 911 guidance; explicit human requests; 3-strike misunderstanding escalation |
| **Voice hallucination** | `hallucination.test.ts` | Grounding checks: every provider/availability claim must exist in the source-of-truth directory; fabricated providers and false availability claims are flagged |
| **Latency** | `latency-audio-quality.test.ts` | End-to-end STT→LLM→TTS budget (≤1500 ms conversational threshold); identifies which stage blew the budget |
| **Audio quality** | `latency-audio-quality.test.ts` | MOS-like 1–5 scoring from SNR, packet loss, jitter, sample rate; acceptance gates |
| **Tool calling** | `tool-calling.test.ts` | Tool-call contracts: correct tool + exact args; no calls while slots are missing; no calls on escalation paths; no undefined arguments |
| **PII / compliance** | `pii-compliance.test.ts` | Phone / email / SSN / SIN / health-card / DOB detection; idempotent redaction; **call summaries must never contain raw PII** even when the caller spoke it |
| **Call summaries** | `conversation-flow.test.ts` | Intent, outcome, and escalation reason captured; PII-safe by construction |

## Design decisions

- **Deterministic degradation, not random**: STT errors are seeded per word-position, so a higher error rate produces a strict superset of a lower rate's errors — accent/noise comparisons are monotonic and never flaky.
- **Emergency short-circuits everything**: an emergency utterance mid-slot-filling abandons the flow and escalates. Tests enforce that no tool calls fire on escalation paths.
- **Slot-filling continuation**: "a cardiologist please" while booking must be treated as an answer, not an intent switch to `find_specialist` — a classic voice-agent state bug this suite caught during development.
- **Compliance as an invariant**: PII redaction is applied at the summary boundary and tested end-to-end, not just at the detector unit level.

## Run it

```bash
npm install
npm run typecheck
npm test
```

64 tests across 7 suites. CI runs on every push via GitHub Actions.

## Roadmap

- Prosody / sentiment-shift detection for frustration-based escalation
- Multi-language STT degradation profiles
- Streaming (partial-transcript) intent stability testing
- DTMF fallback path validation
