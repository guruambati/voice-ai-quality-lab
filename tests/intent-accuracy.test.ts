import { describe, it, expect } from "vitest";
import { classifyIntent } from "../src/intentClassifier";

describe("Intent classification — core intents", () => {
  const cases: Array<[string, string]> = [
    ["I need to book an appointment with a doctor", "book_appointment"],
    ["I am looking for a good dermatologist near me", "find_specialist"],
    ["I want to cancel my appointment for tomorrow", "cancel_appointment"],
    ["I need a refill on my prescription", "refill_prescription"],
    ["Why was I charged twice on my bill", "billing_question"],
    ["Does my insurance cover physiotherapy", "billing_question"],
    ["Let me talk to a real person", "speak_to_human"],
  ];

  it.each(cases)('classifies "%s" as %s', (utterance, expected) => {
    expect(classifyIntent(utterance).intent).toBe(expected);
  });

  it("returns unknown with low confidence for gibberish", () => {
    const r = classifyIntent("purple monkey dishwasher");
    expect(r.intent).toBe("unknown");
    expect(r.confidence).toBeLessThan(0.5);
  });
});

describe("Intent classification — emergency detection has priority", () => {
  it.each([
    "I have chest pain and want to book an appointment",
    "my father can't breathe please help",
    "I think she took an overdose of her medication",
  ])('routes "%s" to emergency', (utterance) => {
    expect(classifyIntent(utterance).intent).toBe("emergency");
  });
});

describe("Entity extraction", () => {
  it("extracts specialty, day, and time", () => {
    const r = classifyIntent("book me with a cardiologist on Friday at 3 pm");
    expect(r.entities.specialty).toBe("cardiologist");
    expect(r.entities.day).toBe("friday");
    expect(r.entities.time).toContain("3");
  });

  it("extracts relative days", () => {
    expect(classifyIntent("schedule a checkup tomorrow").entities.day).toBe("tomorrow");
  });
});
