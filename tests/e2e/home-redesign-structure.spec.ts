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

/**
 * Validates: Requirements 6.3, 6.4
 * Validates: Property P3 (Official WAF Pillar Closure)
 */
test.describe("homepage redesign — Property P3: WAF pillar closure", () => {
  test("the WAF pillar list equals exactly the 5 official pillars", async ({
    page,
  }) => {
    await page.goto("/");
    const wafHeading = page.getByRole("heading", {
      level: 3,
      name: /Azure Well-Architected Framework pillars/i,
    });
    await expect(wafHeading).toBeVisible();

    // Find the <ul> that follows the heading in DOM order.
    const ul = wafHeading.locator("xpath=following-sibling::ul[1]");
    const items = (await ul.locator("li").allInnerTexts()).map((t) => t.trim());

    expect(new Set(items)).toEqual(
      new Set([
        "Reliability",
        "Security",
        "Cost Optimization",
        "Operational Excellence",
        "Performance Efficiency",
      ]),
    );
    expect(items).toHaveLength(5);
  });
});

/**
 * Validates: Requirements 16.3
 * Validates: Property P6 (Heading Hierarchy Integrity)
 */
test.describe("homepage redesign — Property P6: heading hierarchy integrity", () => {
  test("exactly one <h1>; no heading level step > 1 between adjacent headings", async ({
    page,
  }) => {
    await page.goto("/");
    const levels = await page.$$eval("main h1, main h2, main h3, main h4, main h5, main h6", (nodes) =>
      nodes.map((n) => Number((n.tagName || "").replace(/^H/i, ""))),
    );
    expect(levels.filter((l) => l === 1)).toHaveLength(1);
    expect(levels[0]).toBe(1);
    for (let i = 1; i < levels.length; i++) {
      const diff = levels[i] - levels[i - 1];
      expect(
        diff <= 1,
        `Heading level jump from h${levels[i - 1]} to h${levels[i]} at index ${i}`,
      ).toBe(true);
    }
  });
});

/**
 * Validates: Requirements 7.5, 8.4, 16.4
 * Validates: Property P7 (Image Alt Text Completeness)
 */
test.describe("homepage redesign — Property P7: image alt text completeness", () => {
  test("every <img> has a non-empty alt", async ({ page }) => {
    await page.goto("/");
    const offenders = await page.$$eval("main img", (nodes) =>
      nodes
        .map((n) => ({
          src: n.getAttribute("src") ?? "",
          alt: (n.getAttribute("alt") ?? "").trim(),
        }))
        .filter((item) => item.alt.length === 0),
    );
    expect(offenders, `Found <img> elements with empty alt: ${JSON.stringify(offenders)}`).toEqual([]);
  });

  test("every role=img element has a non-empty aria-label or aria-labelledby target", async ({
    page,
  }) => {
    await page.goto("/");
    const offenders = await page.$$eval('main [role="img"]', (nodes) =>
      nodes
        .map((n) => {
          const ariaLabel = (n.getAttribute("aria-label") ?? "").trim();
          const ariaLabelledby = (n.getAttribute("aria-labelledby") ?? "").trim();
          let labelledbyText = "";
          if (ariaLabelledby) {
            const ids = ariaLabelledby.split(/\s+/);
            labelledbyText = ids
              .map((id) => document.getElementById(id)?.textContent ?? "")
              .join(" ")
              .trim();
          }
          return {
            outerHTMLSnippet: (n as HTMLElement).outerHTML.slice(0, 120),
            ariaLabel,
            labelledbyText,
          };
        })
        .filter((item) => item.ariaLabel.length === 0 && item.labelledbyText.length === 0),
    );
    expect(
      offenders,
      `Found role="img" elements with empty accessible name: ${JSON.stringify(offenders)}`,
    ).toEqual([]);
  });
});

/**
 * Validates: Requirements 1.9, 15.1, 15.2
 * Validates: Property P8 (First-Party Image Sources)
 */
test.describe("homepage redesign — Property P8: first-party image sources", () => {
  test("every <img> src is same-origin or a data: URI", async ({ page, baseURL }) => {
    await page.goto("/");
    const origin = new URL(baseURL ?? page.url()).origin;
    const offenders = await page.$$eval(
      "main img",
      (nodes, pageOrigin) =>
        nodes
          .map((n) => {
            const img = n as HTMLImageElement;
            return { src: img.src ?? "" };
          })
          .filter(({ src }) => {
            if (!src) return true;
            if (src.startsWith("data:")) return false;
            try {
              const u = new URL(src);
              return u.origin !== pageOrigin;
            } catch {
              // relative URL (no origin) — allowed
              return false;
            }
          }),
      origin,
    );
    expect(
      offenders,
      `Found <img> elements sourced from a third-party origin: ${JSON.stringify(offenders)}`,
    ).toEqual([]);
  });
});

/**
 * Validates: Requirements 16.5, 16.6
 * Validates: Property P11 (Focus Indicator Integrity)
 */
test.describe("homepage redesign — Property P11: focus indicator integrity", () => {
  test("every focusable element in <main> shows a visible outline when focused", async ({
    page,
  }) => {
    await page.goto("/");
    const handles = await page
      .locator(
        [
          'main a[href]',
          'main button:not(:disabled)',
          'main input:not([type="hidden"]):not(:disabled)',
          'main select:not(:disabled)',
          'main textarea:not(:disabled)',
          'main summary',
          'main [tabindex]:not([tabindex="-1"])',
        ].join(", "),
      )
      .elementHandles();

    // Guard: at least the two hero CTAs and the final CTA should exist.
    expect(handles.length).toBeGreaterThan(0);

    for (const handle of handles) {
      await handle.focus();
      const result = await handle.evaluate((el) => {
        const cs = getComputedStyle(el as HTMLElement);
        return {
          tagName: el.tagName.toLowerCase(),
          text: (el.textContent ?? "").trim().slice(0, 80),
          ariaLabel: el.getAttribute("aria-label") ?? "",
          isFocused: document.activeElement === el,
          outlineStyle: cs.outlineStyle,
          outlineWidth: parseFloat(cs.outlineWidth || "0"),
          boxShadow: cs.boxShadow,
        };
      });
      expect(result.isFocused, `Element could not receive focus: ${JSON.stringify(result)}`).toBe(
        true,
      );
      expect(
        (result.outlineStyle !== "none" && result.outlineWidth > 0) ||
          result.boxShadow !== "none",
        `Focusable element lacks a visible focus ring: ${JSON.stringify(result)}`,
      ).toBe(true);
    }
  });
});
