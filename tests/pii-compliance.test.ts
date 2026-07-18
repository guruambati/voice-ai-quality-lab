import { describe, it, expect } from "vitest";
import { detectPII, redact } from "../src/piiDetector";
import { createConversation, userSpeaks, summarizeCall } from "../src/conversationManager";

describe("PII detection in transcripts", () => {
  it("detects phone numbers in multiple formats", () => {
    const findings = detectPII("call me at 604-555-1234 or (416) 555-9876");
    expect(findings.filter((f) => f.type === "PHONE")).toHaveLength(2);
  });

  it("detects emails", () => {
    expect(detectPII("send it to jane.doe@example.com").some((f) => f.type === "EMAIL")).toBe(true);
  });

  it("detects SSN and Canadian SIN formats", () => {
    expect(detectPII("my ssn is 123-45-6789").some((f) => f.type === "SSN")).toBe(true);
    expect(detectPII("SIN 123 456 789").some((f) => f.type === "SIN")).toBe(true);
  });

  it("detects health card patterns", () => {
    expect(detectPII("card number 1234-567-890").some((f) => f.type === "HEALTH_CARD")).toBe(true);
  });

  it("detects date-of-birth statements", () => {
    expect(detectPII("I was born January 4 1985").some((f) => f.type === "DOB")).toBe(true);
  });

  it("does not false-positive on clean clinical text", () => {
    expect(detectPII("Patient requests a cardiology appointment on Friday afternoon")).toHaveLength(0);
  });
});

describe("Redaction", () => {
  it("replaces all findings with typed placeholders", () => {
    const out = redact("email jane@x.com, phone 604-555-1234");
    expect(out).not.toContain("jane@x.com");
    expect(out).not.toContain("604-555-1234");
    expect(out).toContain("[REDACTED:EMAIL]");
    expect(out).toContain("[REDACTED:PHONE]");
  });

  it("is idempotent", () => {
    const once = redact("call 604-555-1234");
    expect(redact(once)).toBe(once);
  });
});

describe("Healthcare compliance — summaries must never leak PII", () => {
  it("call summary contains no raw phone/email even when user spoke them", () => {
    let s = createConversation();
    s = userSpeaks(s, "book an appointment, my number is 604-555-1234 and email is a@b.co");
    s = userSpeaks(s, "cardiologist");
    s = userSpeaks(s, "friday");
    const summary = summarizeCall(s);
    expect(detectPII(summary)).toHaveLength(0);
  });
});
