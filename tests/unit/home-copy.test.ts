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

/**
 * Validates: Requirements 2.3
 * Validates: Property P2 (Card Description Word Ceilings — platform values ≤ 18 words)
 */
describe("HOME_COPY.platformValues — Property P2: ≤ 18 words per card body", () => {
  const cards = HOME_COPY.platformValues;

  it("each platform value card body has ≤ 18 whitespace-separated words (deterministic)", () => {
    for (const card of cards) {
      const wordCount = card.body.trim().split(/\s+/).filter(Boolean).length;
      expect(
        wordCount,
        `Card "${card.title}" body exceeds 18 words: "${card.body}" (${wordCount} words)`,
      ).toBeLessThanOrEqual(18);
    }
  });

  it("fast-check: randomly selecting any card's body always yields wordCount ≤ 18", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: cards.length - 1 }), (index) => {
        const body = cards[index].body;
        const wordCount = body.trim().split(/\s+/).filter(Boolean).length;
        expect(wordCount).toBeLessThanOrEqual(18);
      }),
      { numRuns: 200 },
    );
  });
});

/**
 * Validates: Requirements 10.3, 13.3
 * Validates: Property P2 (Card Description Word Ceilings — trust tiles ≤ 20 words)
 */
describe("HOME_COPY.trust.tiles — Property P2: ≤ 20 words per tile description", () => {
  const tiles = HOME_COPY.trust.tiles;

  it("there are exactly five trust tiles in the documented order", () => {
    expect(tiles.map((t) => t.label)).toEqual([
      "Permission-aware",
      "Evidence-linked",
      "Human-reviewed",
      "Export-controlled",
      "Enterprise-ready",
    ]);
  });

  it("each trust tile description has ≤ 20 whitespace-separated words (deterministic)", () => {
    for (const tile of tiles) {
      const wordCount = tile.description.trim().split(/\s+/).filter(Boolean).length;
      expect(
        wordCount,
        `Trust tile "${tile.label}" description exceeds 20 words: "${tile.description}" (${wordCount} words)`,
      ).toBeLessThanOrEqual(20);
    }
  });

  it("fast-check: randomly selecting any trust tile description always yields wordCount ≤ 20", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: tiles.length - 1 }), (index) => {
        const description = tiles[index].description;
        const wordCount = description.trim().split(/\s+/).filter(Boolean).length;
        expect(wordCount).toBeLessThanOrEqual(20);
      }),
      { numRuns: 200 },
    );
  });
});
