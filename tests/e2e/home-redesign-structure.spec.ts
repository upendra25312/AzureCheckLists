import { expect, test } from "@playwright/test";
import fc from "fast-check";

/**
 * Structural regression tests for the redesigned homepage.
 *
 * This file hosts the DOM-form properties P3, P4, P6, P7, P8, P11 derived
 * from `.kiro/specs/product-grade-homepage-redesign/requirements.md` and
 * `design.md`.  Property P4 (no emoji in the Cloud Review Tracks and
 * Framework Alignment sections) is added in Increment 4; P3, P6, P7, P8,
 * and P11 are added in Increment 7.
 *
 * Validates: Requirements 6.6, 7.6
 * Validates: Property P4 (No Emoji in Framework and Cloud Review Tracks)
 */

// Unicode emoji ranges from the design:
//   U+1F300 – U+1FAFF (miscellaneous symbols / pictographs / supplemental)
//   U+2600  – U+27BF  (dingbats / miscellaneous symbols)
//   U+1F1E6 – U+1F1FF (regional indicator symbols)
function hasEmoji(text: string): boolean {
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp === undefined) continue;
    if (cp >= 0x1f300 && cp <= 0x1faff) return true;
    if (cp >= 0x2600 && cp <= 0x27bf) return true;
    if (cp >= 0x1f1e6 && cp <= 0x1f1ff) return true;
  }
  return false;
}

test.describe("homepage redesign — Property P4: no emoji in tracks + framework sections", () => {
  test("Cloud Review Tracks section contains no emoji (DOM-wide scan)", async ({
    page,
  }) => {
    await page.goto("/");
    const tracksSection = page.locator('section[data-home-section="tracks"]');
    await expect(tracksSection).toBeVisible();
    const text = (await tracksSection.innerText()) ?? "";
    expect(hasEmoji(text), `Emoji found in tracks section: ${text}`).toBe(false);
  });

  test("Framework Alignment section contains no emoji (DOM-wide scan)", async ({
    page,
  }) => {
    await page.goto("/");
    const frameworkSection = page.locator(
      'section[data-home-section="framework-alignment"]',
    );
    await expect(frameworkSection).toBeVisible();
    const text = (await frameworkSection.innerText()) ?? "";
    expect(hasEmoji(text), `Emoji found in framework section: ${text}`).toBe(
      false,
    );
  });

  test("fast-check: random slices over the tracks + framework text never contain emoji", async ({
    page,
  }) => {
    await page.goto("/");
    const trackText =
      (await page.locator('section[data-home-section="tracks"]').innerText()) ??
      "";
    const frameworkText =
      (await page
        .locator('section[data-home-section="framework-alignment"]')
        .innerText()) ?? "";
    const combined = `${trackText}\n${frameworkText}`;

    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: Math.max(0, combined.length - 1) }),
        fc.integer({ min: 1, max: Math.max(1, combined.length) }),
        (start, length) => {
          const slice = combined.slice(start, start + length);
          expect(hasEmoji(slice)).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });
});
