"use client";

import { useAuthSession } from "@/components/auth-session-provider";
import { useEffect, useState } from "react";
import { listArbReviews } from "@/arb/api";
import { getArbStepHref } from "@/arb/routes";
import type { ArbReviewSummary } from "@/arb/types";
import { buildPrimaryLoginUrl } from "@/lib/review-cloud";
import { trackArbEvent } from "@/lib/telemetry";

const valueCards = [
  {
    title: "Evidence-backed review preparation",
    body: "Helps Rackspace teams analyse uploaded design evidence and surface risks, gaps, and review observations.",
  },
  {
    title: "Framework-aligned architecture checks",
    body: "The Azure track aligns findings to Azure Well-Architected Framework, Microsoft Cloud Adoption Framework, Azure Landing Zone principles, Zero Trust, and Microsoft Learn-backed guidance.",
    chips: ["AWS Well-Architected planned", "Google Cloud Architecture Framework planned"],
  },
  {
    title: "Human-led governance",
    body: "Findings remain architect-reviewed with accept, reject, override, reviewer notes, and final sign-off controls.",
  },
  {
    title: "Board-ready outputs",
    body: "Produces structured outputs for review boards, delivery teams, and leadership reporting. Current exports include Markdown, HTML, and CSV.",
  },
];

const workflowSteps = [
  ["01", "Upload architecture evidence", "Submit HLDs, SOWs, diagrams, spreadsheets, and supporting review artifacts."],
  ["02", "Analyse against review baselines", "Compare evidence with Azure review baselines and source-backed guidance."],
  ["03", "Review findings and confidence", "Inspect evidence-linked findings, severity, reviewer context, and confidence where available."],
  ["04", "Accept, reject, or override", "Keep architects in control of findings, rationale, notes, and final judgement."],
  ["05", "Export review-ready output", "Prepare structured review packages for boards, delivery teams, and leadership follow-up."],
];

const reviewTracks = [
  {
    name: "Azure",
    status: "Available today",
    body: "Azure architecture review intelligence aligned to Azure Well-Architected Framework, Microsoft Cloud Adoption Framework, Azure Landing Zone principles, Zero Trust, and Microsoft Learn-backed guidance.",
    href: "/arb",
    available: true,
  },
  {
    name: "AWS",
    status: "Planned",
    body: "Future review track intended for AWS Well-Architected and AWS service baseline alignment.",
    available: false,
  },
  {
    name: "Google Cloud",
    status: "Planned",
    body: "Future review track intended for Google Cloud Architecture Framework and Google Cloud service baseline alignment.",
    available: false,
  },
];

const decisionOutcomes = [
  ["Approved", "Architecture evidence supports review approval."],
  ["Approved with Conditions", "Architecture can proceed with specific conditions or actions to close."],
  ["Needs Revision", "Important design gaps must be corrected before approval."],
  ["Not Ready for Review", "Evidence is incomplete or major blockers prevent a meaningful review."],
];

const audienceCards = [
  ["Cloud Architect", "Helps prepare structured findings, evidence-backed observations, and defensible review decisions."],
  ["Security Architect", "Helps identify identity, network, encryption, private access, monitoring, and Zero Trust gaps."],
  ["Project Manager", "Helps track review status, conditions to close, blockers, owners, and follow-up actions."],
  ["Practice Lead", "Helps improve review consistency, reusable patterns, and architecture governance quality."],
];

const governancePoints = [
  "Internal Rackspace use only",
  "Human sign-off required",
  "Findings support review preparation, not automatic approval",
  "Source-backed guidance",
  "Finding confidence where implemented",
  "Explicit limitations and reviewer control",
  "No replacement for architecture judgement",
];

const azureServices = [
  ["API Management", "/services/api-management"],
  ["Application Gateway", "/services/azure-application-gateway"],
  ["Azure Firewall", "/services/azure-firewall"],
  ["AKS", "/services/azure-kubernetes-service-aks"],
  ["Key Vault", "/services/azure-key-vault"],
  ["Private DNS", "/services/azure-private-dns"],
  ["Azure AI Foundry", "/services/azure-ai-foundry"],
  ["Azure OpenAI", "/services/azure-openai"],
  ["Azure Monitor", "/services/azure-monitor"],
];

function getActiveStep(review: ArbReviewSummary): number {
  const s = review.workflowState;
  if (s === "Draft") return 2;
  if (s === "Evidence Ready") return 3;
  if (s === "Review In Progress") return 4;
  if (s === "Decision Recorded" || s === "Approved" || s === "Needs Revision" || s === "Rejected") return 5;
  if (s === "Review Complete" || s === "Closed") return 6;
  return 1;
}

function getStepHref(review: ArbReviewSummary) {
  const resolvedReviewId = String(review.reviewId ?? "").trim();
  if (!resolvedReviewId || resolvedReviewId === "undefined" || resolvedReviewId === "null") {
    return "/arb";
  }
  const step = getActiveStep(review);
  if (step <= 3) return getArbStepHref(resolvedReviewId, "upload", "upload-documents");
  if (step === 4) return getArbStepHref(resolvedReviewId, "upload", "run-automated-analysis");
  if (step === 5) return getArbStepHref(resolvedReviewId, "decision");
  return getArbStepHref(resolvedReviewId, "overview");
}

function hasValidReviewId(review: ArbReviewSummary): boolean {
  const reviewId = String(review.reviewId ?? "").trim();
  return Boolean(reviewId) && reviewId !== "undefined" && reviewId !== "null";
}

export default function HomeClientSection() {
  const { principal, resolved, signedIn } = useAuthSession();
  const [latestReview, setLatestReview] = useState<ArbReviewSummary | null>(null);
  const getStartedHref = signedIn ? "/arb" : buildPrimaryLoginUrl("/arb");

  useEffect(() => {
    trackArbEvent({ name: "arb_page_view", properties: { page: "home" } });
  }, []);

  useEffect(() => {
    let active = true;
    if (!resolved || !principal) {
      setLatestReview(null);
      return () => { active = false; };
    }

    async function loadLatestReview() {
      try {
        const payload = await listArbReviews();
        if (!active) return;
        const sorted = [...payload.reviews]
          .filter(hasValidReviewId)
          .sort((a, b) => new Date(b.lastUpdated ?? 0).getTime() - new Date(a.lastUpdated ?? 0).getTime());
        setLatestReview(sorted[0] ?? null);
      } catch {
        if (active) setLatestReview(null);
      }
    }

    void loadLatestReview();
    return () => { active = false; };
  }, [principal, resolved]);

  return (
    <main className="review-intel-home">
      <section className="review-hero" aria-labelledby="home-hero-title">
        <div className="review-hero-copy">
          <p className="review-eyebrow">Rackspace internal cloud governance</p>
          <h1 id="home-hero-title">Rackspace Cloud Architecture Review Intelligence</h1>
          <p className="review-hero-sub">
            Internal review intelligence for turning cloud architecture evidence into structured findings,
            human-approved decisions, and board-ready outputs.
          </p>
          <p className="review-status-line">
            Azure Architecture Review Intelligence is available today. AWS and Google Cloud review tracks are planned for future expansion.
          </p>
          <div className="review-hero-actions" aria-label="Primary actions">
            <a href={getStartedHref} className="review-btn review-btn-primary">Start Azure Review</a>
            <a href="/services" className="review-btn review-btn-secondary">Explore Azure Service Baselines</a>
            <a href="/demo" className="review-text-link">View Demo Review</a>
          </div>
          {signedIn && latestReview && (
            <a href={getStepHref(latestReview)} className="review-resume-card">
              <span>Continue latest review</span>
              <strong>{latestReview.projectName}</strong>
              <small>{latestReview.workflowState}</small>
            </a>
          )}
        </div>
        <div className="review-hero-panel" aria-label="Review governance summary">
          <div className="review-panel-head">
            <span className="review-status-badge review-status-badge-live">Azure available today</span>
            <span className="review-panel-kicker">Reviewer controlled</span>
          </div>
          <div className="review-panel-flow">
            {["Evidence", "Findings", "Decision", "Board output"].map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
          <div className="review-panel-callout">
            <strong>Human architects retain final authority.</strong>
            <p>Structured analysis supports review preparation and decision records; it does not approve architecture automatically.</p>
          </div>
        </div>
      </section>

      <section className="review-section" aria-labelledby="platform-does-title">
        <div className="review-section-head">
          <p className="review-eyebrow">Platform role</p>
          <h2 id="platform-does-title">What the platform does</h2>
        </div>
        <div className="review-card-grid review-card-grid-4">
          {valueCards.map((card) => (
            <article key={card.title} className="review-card">
              <h3>{card.title}</h3>
              <p>{card.body}</p>
              {card.chips && (
                <div className="review-chip-row">
                  {card.chips.map((chip) => <span key={chip} className="review-chip review-chip-muted">{chip}</span>)}
                </div>
              )}
            </article>
          ))}
        </div>
      </section>

      <section className="review-section" aria-labelledby="workflow-title">
        <div className="review-section-head">
          <p className="review-eyebrow">Review workflow</p>
          <h2 id="workflow-title">From evidence to review decision</h2>
        </div>
        <div className="review-workflow">
          {workflowSteps.map(([step, title, body]) => (
            <article key={step} className="review-workflow-step">
              <span>{step}</span>
              <h3>{title}</h3>
              <p>{body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="review-section" aria-labelledby="tracks-title">
        <div className="review-section-head">
          <p className="review-eyebrow">Current and future tracks</p>
          <h2 id="tracks-title">Review tracks</h2>
        </div>
        <div className="review-card-grid review-card-grid-3">
          {reviewTracks.map((track) => {
            const content = (
              <>
                <span className={`review-status-badge${track.available ? " review-status-badge-live" : " review-status-badge-planned"}`}>{track.status}</span>
                <h3>{track.name}</h3>
                <p>{track.body}</p>
              </>
            );
            return track.href ? (
              <a key={track.name} href={track.href} className="review-card review-track-card review-track-card-live">{content}</a>
            ) : (
              <article key={track.name} className="review-card review-track-card review-track-card-planned" aria-disabled="true">{content}</article>
            );
          })}
        </div>
      </section>

      <section className="review-section" aria-labelledby="outcomes-title">
        <div className="review-section-head">
          <p className="review-eyebrow">Decision model</p>
          <h2 id="outcomes-title">Review decision outcomes</h2>
        </div>
        <div className="review-card-grid review-card-grid-4">
          {decisionOutcomes.map(([title, body]) => (
            <article key={title} className="review-outcome-card">
              <h3>{title}</h3>
              <p>{body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="review-section" aria-labelledby="teams-title">
        <div className="review-section-head">
          <p className="review-eyebrow">Rackspace delivery roles</p>
          <h2 id="teams-title">Built for Rackspace cloud delivery teams</h2>
          <p>Pre-sales and alliance teams can use review outputs to support better solution shaping and client-ready narratives.</p>
        </div>
        <div className="review-card-grid review-card-grid-4">
          {audienceCards.map(([title, body]) => (
            <article key={title} className="review-card">
              <h3>{title}</h3>
              <p>{body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="review-section review-governance-section" aria-labelledby="governance-title">
        <div className="review-section-head">
          <p className="review-eyebrow">Trust and governance</p>
          <h2 id="governance-title">Designed for governed internal use</h2>
        </div>
        <div className="review-governance-grid">
          {governancePoints.map((point) => (
            <div key={point} className="review-governance-point">
              <span aria-hidden="true" />
              <p>{point}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="review-section review-partners-section" aria-labelledby="partners-title">
        <div className="review-section-head">
          <p className="review-eyebrow">Strategic cloud partnerships</p>
          <h2 id="partners-title">Multi-cloud review intelligence</h2>
          <p>Aligned to the architecture frameworks of the world&apos;s leading cloud providers.</p>
        </div>
        <div className="review-partners-grid">
          <div className="review-partner-card review-partner-card-active">
            <span className="review-partner-icon">☁️</span>
            <strong>Microsoft Azure</strong>
            <span className="review-status-badge review-status-badge-live">Available</span>
            <p>Well-Architected Framework, Cloud Adoption Framework, Landing Zones, Zero Trust</p>
          </div>
          <div className="review-partner-card review-partner-card-planned">
            <span className="review-partner-icon">☁️</span>
            <strong>Amazon Web Services</strong>
            <span className="review-status-badge review-status-badge-planned">Planned</span>
            <p>AWS Well-Architected Framework, AWS service baselines</p>
          </div>
          <div className="review-partner-card review-partner-card-planned">
            <span className="review-partner-icon">☁️</span>
            <strong>Google Cloud</strong>
            <span className="review-status-badge review-status-badge-planned">Planned</span>
            <p>Google Cloud Architecture Framework, GCP service baselines</p>
          </div>
        </div>
      </section>

      <section className="review-section" aria-labelledby="baselines-title">
        <div className="review-section-head">
          <p className="review-eyebrow">Azure baseline examples</p>
          <h2 id="baselines-title">Azure service baselines available today</h2>
          <p>Service Explorer currently contains Azure service baselines only. AWS and Google Cloud service baselines are planned for future expansion.</p>
        </div>
        <div className="review-service-grid">
          {azureServices.map(([name, href]) => (
            <a key={name} href={href} className="review-service-card">
              <span>{name}</span>
              <small>Open baseline</small>
            </a>
          ))}
        </div>
      </section>

      <section className="review-final-cta" aria-labelledby="final-cta-title">
        <h2 id="final-cta-title">Make every cloud architecture review more consistent, evidence-based, and easier to defend.</h2>
        <div className="review-hero-actions">
          <a href={getStartedHref} className="review-btn review-btn-primary">Start Azure Review</a>
          <a href="/services" className="review-btn review-btn-secondary">Open Azure Service Explorer</a>
        </div>
      </section>
    </main>
  );
}
