import { describe, it, expect } from "vitest";
import { createConversation, userSpeaks } from "../src/conversationManager";

describe("Tool calling contract", () => {
  it("schedule_appointment is called with exactly the filled slots", () => {
    let s = createConversation();
    s = userSpeaks(s, "book me a neurologist appointment on Monday");
    const call = s.turns.at(-1)?.toolCalls?.[0];
    expect(call).toBeDefined();
    expect(call!.name).toBe("schedule_appointment");
    expect(call!.args).toEqual({ specialty: "neurologist", day: "monday" });
  });

  it("no tool call is emitted while slots are missing", () => {
    let s = createConversation();
    s = userSpeaks(s, "I want to book an appointment");
    const anyToolCall = s.turns.some((t) => (t.toolCalls?.length ?? 0) > 0);
    expect(anyToolCall).toBe(false);
  });

  it("no tool call is emitted on escalation paths", () => {
    let s = createConversation();
    s = userSpeaks(s, "I have chest pain");
    expect(s.turns.some((t) => (t.toolCalls?.length ?? 0) > 0)).toBe(false);
  });

  it("tool call arguments never contain undefined values", () => {
    let s = createConversation();
    s = userSpeaks(s, "refill my lisinopril prescription");
    const call = s.turns.at(-1)?.toolCalls?.[0];
    expect(Object.values(call!.args).every((v) => typeof v === "string" && v.length > 0)).toBe(true);
  });
});
