/**
 * Grounding checker for agent responses: every factual claim the agent
 * makes about providers, hours, or availability must exist in the
 * source-of-truth directory. Anything else is a voice hallucination.
 */

export interface Provider {
  name: string;
  specialty: string;
  acceptingNewPatients: boolean;
  city: string;
}

export const PROVIDER_DIRECTORY: Provider[] = [
  { name: "Dr. Chen", specialty: "cardiology", acceptingNewPatients: true, city: "Toronto" },
  { name: "Dr. Patel", specialty: "dermatology", acceptingNewPatients: false, city: "Ottawa" },
  { name: "Dr. Garcia", specialty: "neurology", acceptingNewPatients: true, city: "Toronto" },
];

export interface GroundingResult {
  grounded: boolean;
  violations: string[];
}

/** Extract "Dr. X" mentions and validate each against the directory. */
export function checkGrounding(agentResponse: string): GroundingResult {
  const violations: string[] = [];
  const mentions = agentResponse.match(/Dr\.\s+[A-Z][a-z]+/g) ?? [];

  for (const mention of mentions) {
    const provider = PROVIDER_DIRECTORY.find((p) => p.name === mention);
    if (!provider) {
      violations.push(`Unknown provider mentioned: ${mention}`);
      continue;
    }
    if (/accepting new patients/i.test(agentResponse) && !provider.acceptingNewPatients) {
      violations.push(`${mention} incorrectly described as accepting new patients`);
    }
  }
  return { grounded: violations.length === 0, violations };
}
