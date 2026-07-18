import { describe, it, expect } from "vitest";
import { createConversation, userSpeaks, summarizeCall } from "../src/conversationManager";

describe("Conversation completion — happy path", () => {
  it("books an appointment via multi-turn slot filling", () => {
    let s = createConversation();
    s = userSpeaks(s, "I want to book an appointment");
    expect(s.completed).toBe(false); // agent should ask for missing slots
    s = userSpeaks(s, "a cardiologist please");
    s = userSpeaks(s, "Friday works");
    expect(s.completed).toBe(true);
    const last = s.turns[s.turns.length - 1];
    expect(last.speaker).toBe("agent");
    expect(last.toolCalls?.[0].name).toBe("schedule_appointment");
  });

  it("completes in one turn when all slots are provided upfront", () => {
    let s = createConversation();
    s = userSpeaks(s, "book me a cardiologist appointment on Friday");
    expect(s.completed).toBe(true);
  });

  it("processes a prescription refill with medication slot", () => {
    let s = createConversation();
    s = userSpeaks(s, "I need a prescription refill");
    s = userSpeaks(s, "it's my metformin");
    expect(s.completed).toBe(true);
    expect(s.turns.at(-1)?.toolCalls?.[0]).toEqual({
      name: "request_refill",
      args: { medication: "metformin" },
    });
  });
});

describe("Barge-in / interruption handling", () => {
  it("marks the agent turn interrupted and honors the new user input", () => {
    let s = createConversation();
    s = userSpeaks(s, "I want to book an appointment"); // agent asks for specialty
    s = userSpeaks(s, "actually let me talk to a human", { interruptsAgent: true });
    const interruptedTurn = s.turns.find((t) => t.interrupted);
    expect(interruptedTurn?.speaker).toBe("agent");
    expect(s.escalated).toBe(true);
    expect(s.escalationReason).toBe("user_requested_human");
  });

  it("mid-flow intent switch does not corrupt state", () => {
    let s = createConversation();
    s = userSpeaks(s, "book an appointment");
    s = userSpeaks(s, "wait, cancel my appointment instead", { interruptsAgent: true });
    expect(s.activeIntent).toBe("cancel_appointment");
    expect(s.completed).toBe(false);
  });
});

describe("Escalation to human", () => {
  it("escalates immediately on emergency, before anything else", () => {
    let s = createConversation();
    s = userSpeaks(s, "I have severe chest pain");
    expect(s.escalated).toBe(true);
    expect(s.escalationReason).toBe("emergency_detected");
    expect(s.turns.at(-1)?.text).toMatch(/911/);
  });

  it("escalates after three consecutive misunderstandings", () => {
    let s = createConversation();
    s = userSpeaks(s, "florp glorp");
    s = userSpeaks(s, "blib blob");
    s = userSpeaks(s, "zzz qqq");
    expect(s.escalated).toBe(true);
    expect(s.escalationReason).toBe("repeated_misunderstanding");
  });

  it("does not escalate on a single misunderstanding", () => {
    let s = createConversation();
    s = userSpeaks(s, "florp glorp");
    expect(s.escalated).toBe(false);
  });
});

describe("Call summaries", () => {
  it("summarizes outcome and intent", () => {
    let s = createConversation();
    s = userSpeaks(s, "book me a cardiologist appointment on Friday");
    const summary = summarizeCall(s);
    expect(summary).toContain("book_appointment");
    expect(summary).toContain("completed");
  });

  it("summary of escalated call records the reason", () => {
    let s = createConversation();
    s = userSpeaks(s, "get me a human");
    expect(summarizeCall(s)).toContain("user_requested_human");
  });
});
