"use client";

import Link from "next/link";

// ── Mock data ────────────────────────────────────────────────────────────────

const DEMO_REVIEW = {
  reviewId: "demo-contoso-lz-2026",
  projectName: "Contoso Financial Services — Azure Landing Zone",
  customerName: "Contoso Bank",
  workflowState: "Review In Progress",
  evidenceReadinessState: "Ready with Gaps",
  overallScore: 72,
  recommendation: "Needs Revision",
  assignedReviewer: "Senior Cloud Architect",
  lastUpdated: "2026-05-03T10:30:00Z",
  documentCount: 4,
};

const DEMO_FILES = [
  { name: "Contoso_HLD_v2.1.pdf", category: "High-Level Design", size: "1.4 MB" },
  { name: "Network_Architecture.drawio", category: "Network Diagram", size: "280 KB" },
  { name: "Statement_of_Work.docx", category: "Statement of Work", size: "520 KB" },
  { name: "Azure_LZ_Requirements.xlsx", category: "Requirements", size: "190 KB" },
];

const DEMO_FINDINGS = [
  {
    findingId: "demo-f-001",
    severity: "Critical",
    domain: "Security",
    title: "Application subnet has no NSG",
    findingStatement:
      "The application-tier subnet in the Hub-Spoke topology has no Network Security Group attached. All traffic from the internet-facing load balancer flows unrestricted to application VMs.",
    whyItMatters:
      "Without an NSG, a compromised front-end VM can make lateral connections to any resource in the VNet — including the database subnet — with no network-layer enforcement.",
    recommendation:
      "Attach an NSG to the application subnet. Deny all inbound except the load balancer health probe and port 443 from the WAF subnet. Allow only port 1433 outbound to the database subnet.",
    evidenceBasis: "Extracted from Network_Architecture.drawio — subnet config table, row 4.",
    criticalBlocker: true,
    status: "Open",
    owner: null,
  },
  {
    findingId: "demo-f-002",
    severity: "Critical",
    domain: "Security",
    title: "Azure OpenAI endpoint exposed without APIM throttling",
    findingStatement:
      "The Azure OpenAI instance is reachable directly over its public endpoint from any authenticated caller. No APIM gateway, rate-limit policy, or per-consumer quota is defined.",
    whyItMatters:
      "Direct endpoint exposure allows a single compromised API key to exhaust the provisioned throughput unit (PTU) budget in minutes. For a financial-services workload this constitutes both a cost and an availability risk.",
    recommendation:
      "Route all OpenAI traffic through APIM. Apply a rate-limit-by-key policy (e.g. 60 RPM per consumer). Enable diagnostic logging to Application Insights.",
    evidenceBasis: "Extracted from Contoso_HLD_v2.1.pdf — section 6, AI integration.",
    criticalBlocker: true,
    status: "Open",
    owner: null,
  },
  {
    findingId: "demo-f-003",
    severity: "High",
    domain: "Reliability",
    title: "Single-region deployment with no failover target",
    findingStatement:
      "All workload resources are deployed to UK South. The SOW states 99.95% availability SLA but no secondary region, no Traffic Manager profile, and no geo-redundant storage replication is configured.",
    whyItMatters:
      "A regional Azure incident would take the entire workload offline. Current RPO is undefined and RTO exceeds the contractual SLA.",
    recommendation:
      "Add UK West as a paired failover region. Configure geo-redundant storage, Azure Site Recovery for IaaS VMs (or equivalent for PaaS), and a Traffic Manager or Front Door endpoint failover policy. Document the RPO/RTO in the DR runbook.",
    evidenceBasis: "Extracted from Contoso_HLD_v2.1.pdf — deployment topology, section 3.",
    criticalBlocker: false,
    status: "Open",
    owner: "Platform Team",
  },
  {
    findingId: "demo-f-004",
    severity: "High",
    domain: "Security",
    title: "Storage accounts allow public blob access",
    findingStatement:
      "Three storage accounts (artefacts, reports, and audit-logs) have AllowBlobPublicAccess set to true. The audit-log container has anonymous read enabled.",
    whyItMatters:
      "Anonymous read on audit logs would allow any external party to enumerate log entries. For a PCI-DSS-scoped workload this is a compliance gap.",
    recommendation:
      "Set AllowBlobPublicAccess to false on all storage accounts. Use SAS tokens with expiry or Managed Identity + role assignment for authorised consumers. Enforce with Azure Policy.",
    evidenceBasis: "Extracted from Azure_LZ_Requirements.xlsx — Sheet: Storage, rows 12–14.",
    criticalBlocker: false,
    status: "Owner Assigned",
    owner: "Security Team",
  },
  {
    findingId: "demo-f-005",
    severity: "Medium",
    domain: "Governance",
    title: "No Azure Policy initiative assigned to Landing Zone subscription",
    findingStatement:
      "The workload subscription has no Policy initiative assigned. Mandatory tags (CostCenter, Environment, Owner) are absent on 14 of 22 resources.",
    whyItMatters:
      "Without policy enforcement, resources created by automation or ad-hoc can bypass naming, tagging, and SKU constraints. The missing CostCenter tag prevents cost chargeback to the Contoso business unit.",
    recommendation:
      "Assign the CIS Azure v2.0.0 or Microsoft Cloud Security Benchmark initiative at the subscription level. Create a custom initiative for mandatory tags and set deny effect.",
    evidenceBasis:
      "Extracted from Contoso_HLD_v2.1.pdf — governance section, and confirmed in Azure_LZ_Requirements.xlsx.",
    criticalBlocker: false,
    status: "Open",
    owner: null,
  },
  {
    findingId: "demo-f-006",
    severity: "Low",
    domain: "Operational Excellence",
    title: "No resource lock on production resource group",
    findingStatement:
      "The production resource group has no CanNotDelete or ReadOnly lock. Accidental deletion of the resource group would destroy all production resources without a confirmation gate.",
    whyItMatters: "Azure resource locks are a low-cost last-resort guard against operational incidents.",
    recommendation:
      "Apply a CanNotDelete lock to the production resource group. Document the lock-removal procedure in the operations runbook.",
    evidenceBasis: "Absence confirmed in Azure_LZ_Requirements.xlsx — Sheet: Ops Controls.",
    criticalBlocker: false,
    status: "Open",
    owner: null,
  },
];

const DEMO_DOMAIN_SCORES = [
  { domain: "Security", score: 58, weight: 25, reason: "Two critical blockers (NSG gap, OpenAI exposure) and public storage access significantly reduce the security posture score.", findings: ["demo-f-001", "demo-f-002", "demo-f-004"] },
  { domain: "Reliability", score: 65, weight: 20, reason: "Single-region deployment without documented RTO/RPO. No failover target or geo-replication configured.", findings: ["demo-f-003"] },
  { domain: "Governance", score: 62, weight: 15, reason: "No Azure Policy initiative. Mandatory tag compliance is 36%. Cost chargeback is blocked.", findings: ["demo-f-005"] },
  { domain: "Operational Excellence", score: 75, weight: 15, reason: "IaC is present (Bicep). CI/CD is wired. Resource lock gap is low severity but needs closing.", findings: ["demo-f-006"] },
  { domain: "Cost Optimization", score: 83, weight: 10, reason: "Appropriate SKU selections. Reserved instances planned for production. Minor gap: no APIM cost cap on OpenAI.", findings: ["demo-f-002"] },
  { domain: "Performance Efficiency", score: 88, weight: 8, reason: "Auto-scale configured on all App Service plans. CDN in place for static assets. Load test results attached.", findings: [] },
  { domain: "AI Readiness", score: 70, weight: 5, reason: "Azure OpenAI integrated but lacking throttling, prompt safety guardrails, and content filter configuration.", findings: ["demo-f-002"] },
  { domain: "Sustainability", score: 85, weight: 2, reason: "UK South has high renewable energy mix. No over-provisioned SKUs identified.", findings: [] },
];

const DEMO_NEXT_ACTIONS = [
  "Attach NSG to application subnet with deny-all-inbound default rule before deployment proceeds.",
  "Route Azure OpenAI traffic through APIM with per-key rate limits and diagnostic logging.",
  "Document DR strategy with explicit RPO/RTO targets aligned to the 99.95% SLA commitment.",
  "Disable AllowBlobPublicAccess on all three storage accounts; verify audit-log container is private.",
  "Assign Policy initiative at subscription scope and enforce mandatory tag compliance.",
];

const SEV_COLOR: Record<string, { bg: string; text: string; border: string }> = {
  Critical: { bg: "#FEF2F2", text: "#DC2626", border: "#FECACA" },
  High:     { bg: "#FFF7ED", text: "#D97706", border: "#FED7AA" },
  Medium:   { bg: "#FFFBEB", text: "#92400E", border: "#FDE68A" },
  Low:      { bg: "#F0FDF4", text: "#16A34A", border: "#BBF7D0" },
};

const STATUS_COLOR: Record<string, string> = {
  "Open": "#DC2626",
  "Owner Assigned": "#D97706",
  "Closed": "#16A34A",
};

function scoreColor(score: number) {
  if (score >= 85) return "#16A34A";
  if (score >= 70) return "#D97706";
  return "#DC2626";
}

function overallScoreClass(score: number) {
  if (score >= 85) return "arb-shell-score-good";
  if (score >= 70) return "arb-shell-score-warning";
  return "arb-shell-score-risk";
}

// ── Component ────────────────────────────────────────────────────────────────

export function DemoReviewPage() {
  const criticalCount = DEMO_FINDINGS.filter((f) => f.severity === "Critical").length;
  const highCount = DEMO_FINDINGS.filter((f) => f.severity === "High").length;
  const blockers = DEMO_FINDINGS.filter((f) => f.criticalBlocker).length;

  return (
    <main className="arb-page-stack">

      {/* ── Demo banner ───────────────────────────────────────────── */}
      <div style={{
        background: "#EFF6FF",
        borderBottom: "1px solid #BFDBFE",
        padding: "10px 24px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: 8,
      }}>
        <p style={{ margin: 0, fontSize: "0.88rem", color: "#1E40AF", fontWeight: 600 }}>
          Demo — This is a sample review with synthetic data. No authentication required.
        </p>
        <div style={{ display: "flex", gap: 12 }}>
          <Link href="/arb" className="primary-button" style={{ fontSize: "0.85rem", padding: "6px 14px" }}>
            Start a real review →
          </Link>
          <Link href="/" style={{ fontSize: "0.85rem", color: "#1E40AF", textDecoration: "none", display: "flex", alignItems: "center" }}>
            ← Home
          </Link>
        </div>
      </div>

      {/* ── Command panel ─────────────────────────────────────────── */}
      <section className="review-command-panel">
        <div className="detail-command-grid">
          <div className="detail-command-copy">
            <p className="header-badge">Review Workspace</p>
            <h1 className="review-command-title">{DEMO_REVIEW.projectName}</h1>
            <p className="review-command-summary">
              Architecture review for a financial-services Azure Landing Zone migration.
              Two critical blockers prevent approval. Five findings require owner assignment before the next board date.
            </p>
            <div className="board-summary-row">
              <span className="pill">Customer: {DEMO_REVIEW.customerName}</span>
              <span className="pill">Reviewer: {DEMO_REVIEW.assignedReviewer}</span>
              <span className="pill">Review ID: {DEMO_REVIEW.reviewId}</span>
              <span className="pill">{DEMO_REVIEW.documentCount} documents uploaded</span>
            </div>
            <div className="button-row">
              <Link href="/arb" className="primary-button">Start a real review</Link>
              <Link href="/" className="secondary-button">Back to home</Link>
            </div>
          </div>

          <aside className="detail-command-sidecar future-card arb-shell-sidecar-card">
            <p className="board-card-subtitle">Current status</p>
            <div className="arb-shell-sidecar-metrics">
              <div className="arb-shell-metric">
                <p className="arb-shell-metric-label">Workflow</p>
                <p className="arb-shell-metric-value">{DEMO_REVIEW.workflowState}</p>
              </div>
              <div className="arb-shell-metric">
                <p className="arb-shell-metric-label">Evidence</p>
                <p className="arb-shell-metric-value">{DEMO_REVIEW.evidenceReadinessState}</p>
              </div>
              <div className="arb-shell-metric">
                <p className="arb-shell-metric-label">Recommendation</p>
                <p className="arb-shell-metric-value">{DEMO_REVIEW.recommendation}</p>
              </div>
              <div className="arb-shell-metric">
                <p className="arb-shell-metric-label">Score</p>
                <p className={`arb-shell-metric-value arb-shell-score ${overallScoreClass(DEMO_REVIEW.overallScore)}`}>
                  {DEMO_REVIEW.overallScore}
                </p>
              </div>
            </div>
            <p className="arb-shell-posture-note">
              Resolve 2 critical blockers before advancing to final sign-off.
            </p>
          </aside>
        </div>

        {/* Step strip — visual only in demo */}
        <nav className="arb-step-strip" aria-label="ARB workflow steps">
          {["Overview", "Upload", "Requirements", "Evidence", "Findings", "Scorecard", "Decision"].map((label, i) => (
            <span
              key={label}
              className={`arb-step-link${i === 4 ? " arb-step-link-active" : i < 4 ? " arb-step-link-complete" : ""}`}
              style={{ cursor: "default" }}
            >
              {label}
            </span>
          ))}
        </nav>
      </section>

      {/* ── Main body ─────────────────────────────────────────────── */}
      <div className="arb-shell-grid">
        <section className="surface-panel arb-shell-main">

          {/* ── Uploaded files ──────────────────────────────────── */}
          <div style={{ padding: "20px 24px", borderBottom: "1px solid #F3F4F6" }}>
            <p style={{ margin: "0 0 14px", fontSize: "0.82rem", fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "#6B7280" }}>
              Uploaded evidence ({DEMO_FILES.length} files)
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              {DEMO_FILES.map((f) => (
                <div key={f.name} style={{ background: "#F9FAFB", border: "1px solid #E5E7EB", borderRadius: 8, padding: "10px 14px", minWidth: 180 }}>
                  <p style={{ margin: 0, fontSize: "0.88rem", fontWeight: 600, color: "#111827" }}>{f.name}</p>
                  <p style={{ margin: "2px 0 0", fontSize: "0.78rem", color: "#6B7280" }}>{f.category} · {f.size}</p>
                  <p style={{ margin: "4px 0 0", fontSize: "0.78rem", color: "#16A34A", fontWeight: 600 }}>✓ Extracted</p>
                </div>
              ))}
            </div>
          </div>

          {/* ── Findings ────────────────────────────────────────── */}
          <div style={{ padding: "20px 24px 0" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
              <p style={{ margin: 0, fontSize: "0.82rem", fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "#6B7280" }}>
                Findings ({DEMO_FINDINGS.length})
              </p>
              <div style={{ display: "flex", gap: 8 }}>
                {criticalCount > 0 && (
                  <span style={{ ...SEV_COLOR.Critical, border: `1px solid ${SEV_COLOR.Critical.border}`, borderRadius: 6, padding: "2px 10px", fontSize: "0.78rem", fontWeight: 700 }}>
                    {criticalCount} Critical
                  </span>
                )}
                {highCount > 0 && (
                  <span style={{ ...SEV_COLOR.High, border: `1px solid ${SEV_COLOR.High.border}`, borderRadius: 6, padding: "2px 10px", fontSize: "0.78rem", fontWeight: 700 }}>
                    {highCount} High
                  </span>
                )}
                {blockers > 0 && (
                  <span style={{ background: "#FEF2F2", color: "#991B1B", border: "1px solid #FECACA", borderRadius: 6, padding: "2px 10px", fontSize: "0.78rem", fontWeight: 700 }}>
                    {blockers} Blockers
                  </span>
                )}
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 28 }}>
              {DEMO_FINDINGS.map((f) => {
                const sev = SEV_COLOR[f.severity] ?? SEV_COLOR.Low;
                return (
                  <div
                    key={f.findingId}
                    style={{
                      border: `1px solid ${f.criticalBlocker ? "#FECACA" : "#E5E7EB"}`,
                      borderLeft: `4px solid ${sev.text}`,
                      borderRadius: 8,
                      padding: "16px 20px",
                      background: f.criticalBlocker ? "#FFFAFA" : "#FFFFFF",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6, flexWrap: "wrap" }}>
                          <span style={{ background: sev.bg, color: sev.text, border: `1px solid ${sev.border}`, borderRadius: 5, padding: "1px 9px", fontSize: "0.75rem", fontWeight: 700 }}>
                            {f.severity}
                          </span>
                          <span style={{ background: "#EFF6FF", color: "#1D4ED8", border: "1px solid #BFDBFE", borderRadius: 5, padding: "1px 9px", fontSize: "0.75rem", fontWeight: 600 }}>
                            {f.domain}
                          </span>
                          {f.criticalBlocker && (
                            <span style={{ background: "#FEF2F2", color: "#991B1B", border: "1px solid #FECACA", borderRadius: 5, padding: "1px 9px", fontSize: "0.75rem", fontWeight: 700 }}>
                              ⛔ Blocker
                            </span>
                          )}
                          <span style={{ fontSize: "0.75rem", color: STATUS_COLOR[f.status] ?? "#6B7280", fontWeight: 600 }}>
                            {f.status}{f.owner ? ` · ${f.owner}` : ""}
                          </span>
                        </div>
                        <p style={{ margin: "0 0 6px", fontSize: "0.95rem", fontWeight: 700, color: "#111827" }}>{f.title}</p>
                        <p style={{ margin: "0 0 6px", fontSize: "0.88rem", color: "#4B5563", lineHeight: 1.6 }}>{f.findingStatement}</p>
                        <p style={{ margin: "0 0 6px", fontSize: "0.83rem", color: "#6B7280", fontStyle: "italic" }}>Why it matters: {f.whyItMatters}</p>
                        <p style={{ margin: "0 0 4px", fontSize: "0.83rem", color: "#374151" }}>
                          <span style={{ fontWeight: 600 }}>Recommendation: </span>{f.recommendation}
                        </p>
                        <p style={{ margin: 0, fontSize: "0.78rem", color: "#9CA3AF" }}>Evidence: {f.evidenceBasis}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ── Scorecard ───────────────────────────────────────── */}
          <div style={{ padding: "20px 24px", borderTop: "1px solid #F3F4F6" }}>
            <p style={{ margin: "0 0 8px", fontSize: "0.82rem", fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "#6B7280" }}>
              Scorecard — weighted domain assessment
            </p>

            {/* Hero score */}
            <div style={{
              background: "#FFF7ED",
              border: "1px solid #FED7AA",
              borderRadius: 10,
              padding: "20px 24px",
              display: "flex",
              alignItems: "center",
              gap: 28,
              flexWrap: "wrap",
              marginBottom: 20,
            }}>
              <div style={{ textAlign: "center" }}>
                <p style={{ margin: 0, fontSize: "3rem", fontWeight: 800, color: "#D97706", lineHeight: 1 }}>72</p>
                <p style={{ margin: "4px 0 0", fontSize: "0.78rem", color: "#6B7280", fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase" }}>Overall</p>
              </div>
              <div style={{ flex: 1, minWidth: 200 }}>
                <p style={{ margin: "0 0 4px", fontSize: "1.05rem", fontWeight: 700, color: "#111827" }}>
                  Needs Revision — 2 critical blockers must be resolved
                </p>
                <p style={{ margin: 0, fontSize: "0.9rem", color: "#4B5563", lineHeight: 1.6 }}>
                  Security and Reliability domains are below the 70-point approval threshold.
                  Cost Optimization and Performance Efficiency meet board standards.
                  Governance gap requires policy initiative assignment before UAT sign-off.
                </p>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: "0.83rem" }}>
                <span style={{ color: "#DC2626", fontWeight: 700 }}>⛔ {blockers} critical blockers</span>
                <span style={{ color: "#D97706", fontWeight: 600 }}>⚠ {DEMO_FINDINGS.filter(f => f.severity === "High").length} high findings</span>
                <span style={{ color: "#6B7280" }}>Evidence: Ready with Gaps</span>
              </div>
            </div>

            {/* Domain bars */}
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 28 }}>
              {DEMO_DOMAIN_SCORES.sort((a, b) => a.score - b.score).map((ds) => {
                const color = scoreColor(ds.score);
                return (
                  <div key={ds.domain} style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <div style={{ width: 160, fontSize: "0.85rem", fontWeight: 600, color: "#374151", flexShrink: 0 }}>
                      {ds.domain}
                      <span style={{ color: "#9CA3AF", fontWeight: 400, fontSize: "0.75rem" }}> ({ds.weight}%)</span>
                    </div>
                    <div style={{ flex: 1, background: "#F3F4F6", borderRadius: 6, height: 14, position: "relative", overflow: "hidden" }}>
                      <div style={{
                        position: "absolute", left: 0, top: 0, bottom: 0,
                        width: `${ds.score}%`,
                        background: color,
                        borderRadius: 6,
                        transition: "width 0.4s ease",
                      }} />
                    </div>
                    <div style={{ width: 36, textAlign: "right", fontSize: "0.88rem", fontWeight: 700, color, flexShrink: 0 }}>
                      {ds.score}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Next actions */}
            <div style={{ background: "#F9FAFB", border: "1px solid #E5E7EB", borderRadius: 10, padding: "16px 20px", marginBottom: 28 }}>
              <p style={{ margin: "0 0 12px", fontSize: "0.82rem", fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "#6B7280" }}>
                Conditions to close
              </p>
              <ol style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 8 }}>
                {DEMO_NEXT_ACTIONS.map((action, i) => (
                  <li key={i} style={{ fontSize: "0.9rem", color: "#374151", lineHeight: 1.6 }}>{action}</li>
                ))}
              </ol>
            </div>

            {/* Decision card */}
            <div style={{
              background: "#FFF7ED",
              border: "2px solid #FED7AA",
              borderRadius: 10,
              padding: "20px 24px",
            }}>
              <p style={{ margin: "0 0 12px", fontSize: "0.82rem", fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "#92400E" }}>
                Reviewer decision (draft)
              </p>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, flexWrap: "wrap" } as React.CSSProperties}>
                {[
                  ["AI Recommendation", "Needs Revision"],
                  ["Reviewer Decision", "Pending — awaiting blocker resolution"],
                  ["Reviewer", DEMO_REVIEW.assignedReviewer],
                  ["Decision Date", "Not yet recorded"],
                ].map(([label, value]) => (
                  <div key={label}>
                    <p style={{ margin: "0 0 2px", fontSize: "0.75rem", fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "#0078D4" }}>{label}</p>
                    <p style={{ margin: 0, fontSize: "0.92rem", fontWeight: 600, color: "#111827" }}>{value}</p>
                  </div>
                ))}
              </div>
              <p style={{ margin: "16px 0 0", fontSize: "0.88rem", color: "#4B5563", fontStyle: "italic", lineHeight: 1.6 }}>
                The AI assessment provides a draft recommendation. The final decision, rationale, and any conditional approvals are recorded by the human reviewer and are immutable once submitted.
              </p>
            </div>
          </div>

        </section>

        {/* ── Sidecar ───────────────────────────────────────────── */}
        <aside className="arb-sidecar-stack" style={{ minWidth: 0 }}>
          <section style={{ padding: "20px", borderRadius: "8px", border: "1px solid #E5E7EB", background: "#FFFFFF" }}>
            <p style={{ margin: "0 0 12px", color: "#111827", fontSize: "0.82rem", fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase" }}>
              Assessment summary
            </p>
            <p style={{ color: "#374151", fontSize: "0.9rem", lineHeight: 1.65, margin: 0 }}>
              {DEMO_REVIEW.projectName} review is in progress. AI recommendation: Needs Revision.
              Evidence readiness: Ready with Gaps. Overall score: 72/100.
              Security and Reliability domains are below the 70-point threshold.
              Two critical blockers must be resolved before approval.
            </p>
          </section>

          <section style={{ padding: "20px", borderRadius: "8px", border: "1px solid #E5E7EB", background: "#FFFFFF" }}>
            <p style={{ margin: "0 0 12px", color: "#111827", fontSize: "0.82rem", fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase" }}>
              Review status
            </p>
            <div style={{ display: "grid", gap: 0 }}>
              {[
                ["Workflow State", DEMO_REVIEW.workflowState],
                ["Evidence", DEMO_REVIEW.evidenceReadinessState],
                ["Recommendation", DEMO_REVIEW.recommendation],
                ["Final Decision", "Pending"],
                ["Assigned Reviewer", DEMO_REVIEW.assignedReviewer],
                ["Review ID", DEMO_REVIEW.reviewId],
                ["Last Updated", "May 3, 2026, 10:30 AM"],
              ].map(([label, value], i, arr) => (
                <div key={label} style={{ padding: "8px 0", borderBottom: i < arr.length - 1 ? "1px solid #F3F4F6" : "none" }}>
                  <div style={{ color: "#0078D4", fontSize: "0.72rem", fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase" as const, marginBottom: 2 }}>{label}</div>
                  <div style={{ color: "#111827", fontSize: "0.92rem", fontWeight: 600 }}>{value}</div>
                </div>
              ))}
            </div>
          </section>

          <section style={{ padding: "20px", borderRadius: "8px", border: "1px solid #EFF6FF", background: "#EFF6FF" }}>
            <p style={{ margin: "0 0 8px", color: "#1E40AF", fontSize: "0.82rem", fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase" as const }}>
              This is a demo
            </p>
            <p style={{ color: "#1E40AF", fontSize: "0.88rem", lineHeight: 1.6, margin: "0 0 14px" }}>
              The full product lets you upload your own architecture documents, run AI-assisted review, override any finding, and export the board pack.
            </p>
            <Link href="/arb" className="primary-button" style={{ display: "block", textAlign: "center", fontSize: "0.88rem" }}>
              Start a real review →
            </Link>
          </section>
        </aside>
      </div>
    </main>
  );
}
