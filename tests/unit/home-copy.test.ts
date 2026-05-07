import { describe, expect, it } from "vitest";
import fc from "fast-check";

import { HOME_COPY } from "../../app/components/home/home-copy";

/**
 * Unit-form property tests for the redesigned homepage copy module.
 *
 * These properties are the per-string invariants that back the DOM-wide
 * Playwright versions (P1, P9) shipped in later increments.  Running them at
 * the copy-module level catches copy regressions before they reach the page.
 *
 * Validates: Requirements 2.5, 12.1, 12.2, 12.4, 12.5, 20.1
 * Validates: Properties P1 (Forbidden Terminology Absence),
 *            P9 (Hyperbole and Endorsement Absence)
 */

const FORBIDDEN_AI_WORD = /\bAI\b/i;
const FORBIDDEN_ARTIFICIAL_INTELLIGENCE = /artificial intelligence/i;

const HYPERBOLE_PHRASES = [
  "revolutionary",
  "game-changing",
  "unbelievable",
  "world-class",
  "best-in-class",
  "guaranteed",
  "100% accurate",
  "fully automated",
  "endorsed by",
  "certified by microsoft",
  "partnered with microsoft",
  "partnered with aws",
  "partnered with google",
] as const;

// Flatten HOME_COPY.hero into a labelled list of all string leaves.
function collectHeroStrings(): ReadonlyArray<{ key: string; value: string }> {
  const entries: Array<{ key: string; value: string }> = [];
  for (const [key, value] of Object.entries(HOME_COPY.hero)) {
    if (typeof value === "string") {
      entries.push({ key: `hero.${key}`, value });
      continue;
    }
    if (Array.isArray(value)) {
      value.forEach((item, idx) => {
        if (typeof item === "string") {
          entries.push({ key: `hero.${key}[${idx}]`, value: item });
        }
      });
    }
  }
  return entries;
}

const HERO_STRINGS = collectHeroStrings();

describe("HOME_COPY.hero — Property P1: Forbidden Terminology Absence", () => {
  it("sanity-checks that the hero copy module exposes strings", () => {
    expect(HERO_STRINGS.length).toBeGreaterThan(0);
  });

  it("no hero string matches /\\bAI\\b/i for any deterministic string", () => {
    for (const { key, value } of HERO_STRINGS) {
      expect(
        FORBIDDEN_AI_WORD.test(value),
        `Forbidden \\bAI\\b token in ${key}: "${value}"`,
      ).toBe(false);
      expect(
        FORBIDDEN_ARTIFICIAL_INTELLIGENCE.test(value),
        `Forbidden "artificial intelligence" phrase in ${key}: "${value}"`,
      ).toBe(false);
    }
  });

  it("fast-check: random non-empty subsets of hero strings never match forbidden terminology", () => {
    fc.assert(
      fc.property(
        fc.subarray(
          HERO_STRINGS.map((entry) => entry.value),
          { minLength: 1 },
        ),
        fc.string({ minLength: 0, maxLength: 4 }),
        (subset, separator) => {
          const concatenated = subset.join(separator);
          expect(FORBIDDEN_AI_WORD.test(concatenated)).toBe(false);
          expect(FORBIDDEN_ARTIFICIAL_INTELLIGENCE.test(concatenated)).toBe(false);
        },
      ),
      { numRuns: 200 },
    );
  });
});

describe("HOME_COPY.hero — Property P9: Hyperbole and Endorsement Absence", () => {
  it("no hero string contains any hyperbole or endorsement phrase (deterministic scan)", () => {
    for (const { key, value } of HERO_STRINGS) {
      const lower = value.toLowerCase();
      for (const phrase of HYPERBOLE_PHRASES) {
        expect(
          lower.includes(phrase),
          `Forbidden phrase "${phrase}" appears in ${key}: "${value}"`,
        ).toBe(false);
      }
    }
  });

  it("fast-check: random subsets of hero strings joined with random separators never contain any hyperbole phrase", () => {
    fc.assert(
      fc.property(
        fc.subarray(
          HERO_STRINGS.map((entry) => entry.value),
          { minLength: 1 },
        ),
        fc.string({ minLength: 0, maxLength: 4 }),
        fc.constantFrom(...HYPERBOLE_PHRASES),
        (subset, separator, phrase) => {
          const concatenated = subset.join(separator).toLowerCase();
          expect(concatenated.includes(phrase)).toBe(false);
        },
      ),
      { numRuns: 200 },
    );
  });
});
