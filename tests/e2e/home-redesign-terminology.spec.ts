import { expect, test } from "@playwright/test";
import fc from "fast-check";

/**
 * DOM-wide terminology guardrail for the redesigned homepage.
 *
 * Validates: Requirements 2.5, 9.5, 10.4, 12.1, 12.2, 12.4, 12.5, 20.1
 * Validates: Property P1 (Forbidden Terminology Absence)
 * Validates: Property P9 (No Marketing Hyperbole or Endorsement Phrases)
 */

const FORBIDDEN_AI_WORD = /\bAI\b/i;
const FORBIDDEN_ARTIFICIAL_INTELLIGENCE = "artificial intelligence";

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

async function readMainText(page: import("@playwright/test").Page): Promise<string> {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("load");
  const text = await page.locator("main").innerText();
  return text ?? "";
}

test.describe("homepage redesign — Property P1: forbidden terminology absence", () => {
  test("no /\\bAI\\b/i match anywhere in <main>", async ({ page }) => {
    const text = await readMainText(page);
    expect(
      FORBIDDEN_AI_WORD.test(text),
      `Forbidden \\bAI\\b token detected in homepage <main>: ${text}`,
    ).toBe(false);
  });

  test("no 'artificial intelligence' substring anywhere in <main>", async ({
    page,
  }) => {
    const text = await readMainText(page);
    expect(
      text.toLowerCase().includes(FORBIDDEN_ARTIFICIAL_INTELLIGENCE),
      "Forbidden 'artificial intelligence' phrase detected in homepage <main>",
    ).toBe(false);
  });

  test("fast-check: random slices of <main> innerText never match forbidden terminology", async ({
    page,
  }) => {
    const text = await readMainText(page);
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: Math.max(0, text.length - 1) }),
        fc.integer({ min: 1, max: Math.max(1, text.length) }),
        (start, length) => {
          const slice = text.slice(start, start + length);
          expect(FORBIDDEN_AI_WORD.test(slice)).toBe(false);
          expect(
            slice.toLowerCase().includes(FORBIDDEN_ARTIFICIAL_INTELLIGENCE),
          ).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });
});

test.describe("homepage redesign — Property P9: hyperbole and endorsement absence", () => {
  test("no hyperbole or endorsement phrase appears in <main> (deterministic)", async ({
    page,
  }) => {
    const text = (await readMainText(page)).toLowerCase();
    for (const phrase of HYPERBOLE_PHRASES) {
      expect(
        text.includes(phrase),
        `Forbidden hyperbole / endorsement phrase "${phrase}" detected in <main>`,
      ).toBe(false);
    }
  });

  test("fast-check: random slice + phrase combination never yields a match", async ({
    page,
  }) => {
    const text = (await readMainText(page)).toLowerCase();
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: Math.max(0, text.length - 1) }),
        fc.integer({ min: 1, max: Math.max(1, text.length) }),
        fc.constantFrom(...HYPERBOLE_PHRASES),
        (start, length, phrase) => {
          const slice = text.slice(start, start + length);
          expect(slice.includes(phrase)).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });
});
