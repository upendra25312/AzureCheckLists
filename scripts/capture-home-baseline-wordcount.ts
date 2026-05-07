/**
 * Captures the baseline word count of the live homepage <main> area.
 *
 * Usage:
 *   npx tsx scripts/capture-home-baseline-wordcount.ts
 *
 * Writes the result to:
 *   .kiro/specs/product-grade-homepage-redesign/baseline-wordcount.json
 *
 * This is the oracle for Correctness Property P10 (Text Volume Reduction).
 */
import { chromium } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { resolve } from "node:path";

const TARGET_URL = "https://jolly-sea-014792b10.6.azurestaticapps.net/";
const OUTPUT_PATH = resolve(
  __dirname,
  "../../.kiro/specs/product-grade-homepage-redesign/baseline-wordcount.json",
);

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(TARGET_URL, { waitUntil: "networkidle" });

  const mainText = await page.evaluate(() => {
    const main = document.querySelector("main");
    return main?.innerText ?? "";
  });

  const words = mainText.split(/\s+/).filter((w) => w.length > 0);
  const baselineWordCount = words.length;

  const gitCommit = execSync("git rev-parse HEAD").toString().trim();
  const capturedAt = new Date().toISOString();

  const payload = {
    capturedAt,
    url: TARGET_URL,
    baselineWordCount,
    gitCommit,
  };

  writeFileSync(OUTPUT_PATH, JSON.stringify(payload, null, 2) + "\n");
  console.log("Wrote baseline:", payload);

  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
