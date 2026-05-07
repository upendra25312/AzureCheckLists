/**
 * Central copy module for the redesigned homepage.
 *
 * Every visible string rendered by the new home components lives here so that
 * copy guardrails (forbidden terminology, hyperbole, endorsement) can be
 * reviewed and unit-tested against a single module.
 *
 * See .kiro/specs/product-grade-homepage-redesign/design.md § "home-copy.ts".
 */

export const HOME_COPY = {
  hero: {
    eyebrow: "Rackspace internal cloud governance",
    title: "Cloud Architecture Review Intelligence",
    kicker:
      "Evidence-backed architecture reviews for Azure today, AWS and Google Cloud next.",
    sub: "The platform helps architects convert uploaded evidence into structured findings, framework mappings, review decisions, and executive-ready outputs.",
    primaryCta: "Start Azure Review",
    secondaryCta: "View Sample Review",
    tertiaryCta: "Explore Review Framework",
    trustChips: [
      "CAF aligned",
      "WAF aligned",
      "Evidence-linked findings",
      "Human-reviewed decisions",
      "Export-ready outputs",
    ] as const,
  },
} as const;

export type HomeCopy = typeof HOME_COPY;
