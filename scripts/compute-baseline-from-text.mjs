// One-shot utility: compute the baseline word count from a pasted text file.
// node scripts/compute-baseline-from-text.mjs <path-to-text>
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const textPath = process.argv[2];
if (!textPath) {
  console.error("Usage: node scripts/compute-baseline-from-text.mjs <path-to-text>");
  process.exit(1);
}

const text = readFileSync(textPath, "utf-8");
const words = text.split(/\s+/).filter((w) => w.length > 0);
const baselineWordCount = words.length;

const gitCommit = execSync("git rev-parse HEAD").toString().trim();

const payload = {
  capturedAt: new Date().toISOString(),
  url: "https://jolly-sea-014792b10.6.azurestaticapps.net/",
  baselineWordCount,
  gitCommit,
  note: "Captured from rendered DOM innerText of <main>. See rollback.md for the baseline SHA.",
};

const outputPath = resolve(
  __dirname,
  "../../.kiro/specs/product-grade-homepage-redesign/baseline-wordcount.json",
);
writeFileSync(outputPath, JSON.stringify(payload, null, 2) + "\n");
console.log("Wrote baseline:", payload);
