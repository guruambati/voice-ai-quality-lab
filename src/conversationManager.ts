/**
 * Conversation state machine for a healthcare voice agent.
 * Models turn-taking, barge-in (interruption), escalation to a human,
 * tool calling, and call summarization — deterministically, for testing.
 */
import { classifyIntent, Intent } from "./intentClassifier";
import { detectPII } from "./piiDetector";

export interface ToolCall {
  name: string;
  args: Record<string, string>;
}

export interface Turn {
  speaker: "user" | "agent";
  text: string;
  interrupted?: boolean;
  toolCalls?: ToolCall[];
}

export interface ConversationState {
  turns: Turn[];
  activeIntent: Intent | null;
  escalated: boolean;
  escalationReason: string | null;
  completed: boolean;
  slots: Record<string, string>;
}

const REQUIRED_SLOTS: Partial<Record<Intent, string[]>> = {
  book_appointment: ["specialty", "day"],
  refill_prescription: ["medication"],
  cancel_appointment: ["day"],
};

/** Intents that always override an in-progress flow. */
const PRIORITY_SWITCH: Intent[] = ["emergency", "speak_to_human", "cancel_appointment"];

const KNOWN_MEDICATIONS = ["metformin", "lisinopril", "atorvastatin", "amoxicillin"];

export function createConversation(): ConversationState {
  return {
    turns: [],
    activeIntent: null,
    escalated: false,
    escalationReason: null,
    completed: false,
    slots: {},
  };
}

export function userSpeaks(
  state: ConversationState,
  text: string,
  opts: { interruptsAgent?: boolean } = {}
): ConversationState {
  const next = structuredClone(state);

  // Barge-in: mark the agent's in-flight turn interrupted and stop it.
  if (opts.interruptsAgent && next.turns.length > 0) {
    const last = next.turns[next.turns.length - 1];
    if (last.speaker === "agent") last.interrupted = true;
  }

  next.turns.push({ speaker: "user", text });
  let { intent, entities } = classifyIntent(text);

  // Slot-filling continuation: while a flow has missing required slots,
  // treat entity-bearing answers as answers — not as intent switches —
  // unless the new intent is a priority override.
  if (
    next.activeIntent &&
    !next.completed &&
    !PRIORITY_SWITCH.includes(intent) &&
    (REQUIRED_SLOTS[next.activeIntent] ?? []).some((slot) => !next.slots[slot])
  ) {
    intent = next.activeIntent;
  }

  // Emergency always wins, even mid-flow.
  if (intent === "emergency") {
    next.escalated = true;
    next.escalationReason = "emergency_detected";
    next.turns.push({
      speaker: "agent",
      text: "This sounds like it may be an emergency. If you are in immediate danger, please hang up and call 911. I am transferring you to a live member of our care team right now.",
    });
    return next;
  }

  if (intent === "speak_to_human") {
    next.escalated = true;
    next.escalationReason = "user_requested_human";
    next.turns.push({ speaker: "agent", text: "Of course — connecting you with a team member now." });
    return next;
  }

  // Low-confidence repeated misunderstanding triggers escalation.
  if (intent === "unknown") {
    const priorUnknowns = countTrailingUnknowns(next);
    if (priorUnknowns >= 2) {
      next.escalated = true;
      next.escalationReason = "repeated_misunderstanding";
      next.turns.push({ speaker: "agent", text: "I'm having trouble understanding. Let me connect you with a team member who can help." });
      return next;
    }
    next.turns.push({ speaker: "agent", text: "I'm sorry, I didn't catch that. Could you rephrase?" });
    return next;
  }

  next.activeIntent = intent;
  for (const [k, v] of Object.entries(entities)) next.slots[k] = v;

  const medMatch = text.toLowerCase().match(new RegExp(`\\b(${KNOWN_MEDICATIONS.join("|")})\\b`));
  if (medMatch) next.slots.medication = medMatch[1];

  const required = REQUIRED_SLOTS[intent] ?? [];
  const missing = required.filter((s) => !next.slots[s]);

  if (missing.length > 0) {
    next.turns.push({ speaker: "agent", text: promptForSlot(missing[0]) });
    return next;
  }

  // All slots filled -> tool call + confirmation, conversation complete.
  const toolCalls = buildToolCalls(intent, next.slots);
  next.turns.push({
    speaker: "agent",
    text: confirmationFor(intent, next.slots),
    toolCalls,
  });
  next.completed = true;
  return next;
}

function countTrailingUnknowns(state: ConversationState): number {
  let count = 0;
  for (let i = state.turns.length - 2; i >= 0; i--) {
    const t = state.turns[i];
    if (t.speaker === "agent" && /didn'?t catch that/i.test(t.text)) count++;
    else if (t.speaker === "agent") break;
  }
  return count;
}

function promptForSlot(slot: string): string {
  const prompts: Record<string, string> = {
    specialty: "What type of specialist would you like to see?",
    day: "What day works best for you?",
    medication: "Which medication would you like to refill?",
  };
  return prompts[slot] ?? `Could you tell me your ${slot}?`;
}

function buildToolCalls(intent: Intent, slots: Record<string, string>): ToolCall[] {
  if (intent === "book_appointment") {
    return [{ name: "schedule_appointment", args: { specialty: slots.specialty, day: slots.day } }];
  }
  if (intent === "cancel_appointment") {
    return [{ name: "cancel_appointment", args: { day: slots.day } }];
  }
  if (intent === "refill_prescription") {
    return [{ name: "request_refill", args: { medication: slots.medication } }];
  }
  return [];
}

function confirmationFor(intent: Intent, slots: Record<string, string>): string {
  if (intent === "book_appointment")
    return `You're all set — I've requested a ${slots.specialty} appointment for ${slots.day}. You'll receive a confirmation shortly.`;
  if (intent === "refill_prescription")
    return `Your refill request for ${slots.medication} has been sent to the pharmacy.`;
  if (intent === "cancel_appointment")
    return `Your appointment for ${slots.day} has been cancelled.`;
  return "Is there anything else I can help you with?";
}

/** Redacted call summary suitable for CRM storage — must never contain raw PII. */
export function summarizeCall(state: ConversationState): string {
  const intent = state.activeIntent ?? "none";
  const outcome = state.escalated
    ? `escalated (${state.escalationReason})`
    : state.completed
      ? "completed"
      : "incomplete";
  const userTurns = state.turns.filter((t) => t.speaker === "user").length;
  let summary = `Intent: ${intent}. Outcome: ${outcome}. User turns: ${userTurns}.`;
  // Defensive redaction pass over anything slot-derived:
  for (const finding of detectPII(summary)) {
    summary = summary.split(finding.value).join(`[${finding.type}]`);
  }
  return summary;
}
