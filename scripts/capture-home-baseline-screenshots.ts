/**
 * Captures before/after screenshots of the homepage at 360 / 768 / 1440 px.
 *
 * Usage:
 *   # Capture BEFORE screenshots from the live site:
 *   npx tsx scripts/capture-home-baseline-screenshots.ts before
 *
 *   # Capture AFTER screenshots from a built preview:
 *   BASE_URL=http://localhost:3000 npx tsx scripts/capture-home-baseline-screenshots.ts after
 *
 * Writes:
 *   deliverables/ux/homepage-redesign/{before|after}/home-{360|768|1440}.png
 */
import { chromium, devices } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const WIDTHS = [360, 768, 1440] as const;
const DEFAULT_URL = "https://jolly-sea-014792b10.6.azurestaticapps.net/";

async function main() {
  const mode = process.argv[2] === "after" ? "after" : "before";
  const url = process.env.BASE_URL ?? DEFAULT_URL;
  const outDir = resolve(__dirname, `../../deliverables/ux/homepage-redesign/${mode}`);
  mkdirSync(outDir, { recursive: true });

  const browser = await chromium.launch();

  for (const width of WIDTHS) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();
    await page.goto(url, { waitUntil: "networkidle" });
    await page.waitForTimeout(500);

    const path = resolve(outDir, `home-${width}.png`);
    await page.screenshot({ path, fullPage: true });
    console.log(`Captured ${mode} ${width}px → ${path}`);

    await context.close();
  }

  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
