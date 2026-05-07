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

  /**
   * "What the platform does" — exactly four cards in documented order.
   * Each body MUST remain ≤ 18 whitespace-separated words (Req 2.3, Property P2).
   */
  platformValues: [
    {
      title: "Evidence-backed Review",
      body: "Upload architecture documents and generate traceable findings.",
    },
    {
      title: "Framework-Aligned Checks",
      body: "Map findings to Well-Architected, Cloud Adoption Framework, Landing Zone, and security controls.",
    },
    {
      title: "Human-Led Governance",
      body: "Architects review, approve, reject, or override recommendations.",
    },
    {
      title: "Board-Ready Outputs",
      body: "Export executive summaries, findings registers, and decision packs.",
    },
  ] as const,

  /**
   * "How it works" — six sequential workflow steps (Req 3.1–3.2).
   * Each explanation is a single line.
   */
  workflow: [
    {
      number: "01",
      label: "Upload Evidence",
      explanation: "Submit HLDs, SOWs, diagrams, and supporting artifacts.",
    },
    {
      number: "02",
      label: "Analyze Against Frameworks",
      explanation: "Compare evidence with CAF, WAF, and Landing Zone baselines.",
    },
    {
      number: "03",
      label: "Generate Findings",
      explanation: "Surface evidence-linked risks, gaps, and review observations.",
    },
    {
      number: "04",
      label: "Architect Review",
      explanation: "Accept, reject, override, or annotate each finding.",
    },
    {
      number: "05",
      label: "Approve Decisions",
      explanation: "Capture final sign-off with reviewer rationale.",
    },
    {
      number: "06",
      label: "Export Board Pack",
      explanation: "Produce executive summary, risk register, and decision log.",
    },
  ] as const,

  /**
   * "See the Review Cockpit" — section heading and tile labels (Req 4).
   */
  cockpit: {
    sectionTitle: "See the Review Cockpit",
    tileLabels: {
      score: "Review score",
      severity: "Findings by severity",
      confidence: "Evidence confidence",
      waf: "WAF pillar status",
      caf: "CAF design area coverage",
      heatmap: "Risk heatmap",
      decisions: "Reviewer decisions",
      status: "Overall status",
      risks: "Open risks",
      exports: "Export controls",
    },
    exportDisabledNote:
      "Sample preview. Open a review to enable exports.",
    exportFormats: ["PDF", "Word", "Excel"] as const,
    overallStatus: "In Review",
  },

  /**
   * Sample architecture finding card (Req 5.3 — literal defaults).
   */
  sampleFinding: {
    sectionTitle: "Evidence-linked finding example",
    title: "Public access is enabled on a storage account",
    severity: "High",
    affectedService: "Azure Storage Account",
    frameworkMapping: "Security / Governance / Policy",
    evidenceSource: "Uploaded design document",
    recommendation: "Use private endpoint",
    reviewerDecision: "Accepted",
    exportStatus: "Included in board pack",
  },
} as const;

export type HomeCopy = typeof HOME_COPY;
