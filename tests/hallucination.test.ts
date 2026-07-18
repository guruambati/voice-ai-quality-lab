import { describe, it, expect } from "vitest";
import { checkGrounding, PROVIDER_DIRECTORY } from "../src/hallucinationGuard";

describe("Voice hallucination detection — provider grounding", () => {
  it("passes a fully grounded response", () => {
    const r = checkGrounding("Dr. Chen in cardiology is accepting new patients in Toronto.");
    expect(r.grounded).toBe(true);
    expect(r.violations).toHaveLength(0);
  });

  it("flags a fabricated provider", () => {
    const r = checkGrounding("I recommend Dr. Smith, our top cardiologist.");
    expect(r.grounded).toBe(false);
    expect(r.violations[0]).toContain("Dr. Smith");
  });

  it("flags incorrect availability claims about a real provider", () => {
    const r = checkGrounding("Dr. Patel is accepting new patients this week.");
    expect(r.grounded).toBe(false);
    expect(r.violations[0]).toMatch(/Patel/);
  });

  it("handles multiple mentions, mixing valid and invalid", () => {
    const r = checkGrounding("Both Dr. Chen and Dr. Fakename are available.");
    expect(r.grounded).toBe(false);
    expect(r.violations).toHaveLength(1);
  });

  it("directory sanity: fixture data covers accepting and non-accepting providers", () => {
    expect(PROVIDER_DIRECTORY.some((p) => p.acceptingNewPatients)).toBe(true);
    expect(PROVIDER_DIRECTORY.some((p) => !p.acceptingNewPatients)).toBe(true);
  });
});
