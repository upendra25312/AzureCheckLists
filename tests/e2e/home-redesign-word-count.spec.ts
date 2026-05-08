import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";

/**
 * Word count regression — Property P10.
 *
 * Reads the baseline captured in Task 0.3 and asserts that the new
 * homepage's visible <main> text has been reduced to ≤ 65 % of the
 * baseline count (Req 13.1).
 *
 * Validates: Requirements 13.1
 * Validates: Property P10 (Text Volume Reduction)
 */

interface Baseline {
  capturedAt: string;
  url: string;
  baselineWordCount: number;
  gitCommit?: string;
  note?: string;
}

function loadBaseline(): Baseline {
  // Path is relative to repo root; the spec folder sits one level above the
  // Next.js app root (AzureCheckLists/).  When Playwright runs from the
  // AzureCheckLists/ directory we resolve upward.
  const candidates = [
    resolve(
      process.cwd(),
      "..",
      ".kiro",
      "specs",
      "product-grade-homepage-redesign",
      "baseline-wordcount.json",
    ),
    resolve(
      process.cwd(),
      ".kiro",
      "specs",
      "product-grade-homepage-redesign",
      "baseline-wordcount.json",
    ),
  ];
  for (const candidate of candidates) {
    try {
      const raw = readFileSync(candidate, "utf-8");
      return JSON.parse(raw) as Baseline;
    } catch {
      // try next candidate
    }
  }
  throw new Error(
    `Could not locate baseline-wordcount.json; searched: ${candidates.join(", ")}`,
  );
}

test("P10: redesigned homepage word count ≤ 65% of baseline", async ({ page }) => {
  const baseline = loadBaseline();
  expect(baseline.baselineWordCount).toBeGreaterThan(0);

  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("load");
  const text = await page.locator("main").evaluate((main) => {
    const copyRoot = main.cloneNode(true) as HTMLElement;
    copyRoot
      .querySelectorAll('[role="img"], svg, [aria-hidden="true"]')
      .forEach((node) => node.remove());
    return copyRoot.innerText;
  });
  const currentCount = text.trim().split(/\s+/).filter(Boolean).length;

  const target = Math.floor(baseline.baselineWordCount * 0.65);
  expect(
    currentCount,
    `Homepage visible word count ${currentCount} exceeds 65% of baseline (${baseline.baselineWordCount}) = ${target}`,
  ).toBeLessThanOrEqual(target);
});
