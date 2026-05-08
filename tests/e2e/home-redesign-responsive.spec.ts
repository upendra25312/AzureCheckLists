import { expect, test } from "@playwright/test";

/**
 * Responsive homepage regression — Property P5.
 *
 * For each viewport in {360, 768, 1024, 1280, 1440, 1920}px:
 *   • scrollWidth ≤ clientWidth on <html>
 *   • every heading inside <main> does not overflow its container
 *
 * Validates: Requirements 1.10, 8.5, 17.1, 17.2, 17.3, 17.4
 * Validates: Property P5 (Responsive No-Horizontal-Overflow)
 */

const VIEWPORTS = [
  { width: 360, height: 720 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
] as const;

for (const { width, height } of VIEWPORTS) {
  test(`P5: no horizontal overflow at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("load");

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    const overflowingElements = await page.$$eval("*", (nodes) =>
      nodes
        .map((node) => {
          const el = node as HTMLElement;
          const rect = el.getBoundingClientRect();
          return {
            tag: el.tagName.toLowerCase(),
            className: String(el.className || ""),
            text: (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 60),
            left: Math.round(rect.left),
            right: Math.round(rect.right),
            width: Math.round(rect.width),
          };
        })
        .filter((item) => item.right > document.documentElement.clientWidth + 1 || item.left < -1)
        .slice(0, 8),
    );
    expect(
      overflow.scrollWidth,
      `Horizontal overflow at viewport ${width}x${height}: scrollWidth=${overflow.scrollWidth} clientWidth=${overflow.clientWidth}; offenders=${JSON.stringify(overflowingElements)}`,
    ).toBeLessThanOrEqual(overflow.clientWidth);

    // Every heading must also not overflow its container.
    const headingOverflow = await page.$$eval(
      "main h1, main h2, main h3, main h4, main h5, main h6",
      (nodes) =>
        nodes.map((n) => {
          const el = n as HTMLElement;
          return {
            tag: el.tagName,
            text: (el.textContent ?? "").trim().slice(0, 60),
            scrollWidth: el.scrollWidth,
            clientWidth: el.clientWidth,
          };
        }),
    );
    for (const h of headingOverflow) {
      expect(
        h.scrollWidth,
        `Heading overflow at ${width}x${height}: ${h.tag} "${h.text}" scrollWidth=${h.scrollWidth} clientWidth=${h.clientWidth}`,
      ).toBeLessThanOrEqual(h.clientWidth);
    }
  });
}
