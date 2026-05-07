"use client";

import { useAuthSession } from "@/components/auth-session-provider";
import { useEffect, useState } from "react";
import { listArbReviews } from "@/arb/api";
import { getArbStepHref } from "@/arb/routes";
import type { ArbReviewSummary } from "@/arb/types";
import { buildPrimaryLoginUrl } from "@/lib/review-cloud";
import { trackArbEvent } from "@/lib/telemetry";
import HeroSection from "./home/HeroSection";
import PlatformValueCards from "./home/PlatformValueCards";
import WorkflowDiagram from "./home/WorkflowDiagram";
import ReviewCockpitPreview from "./home/ReviewCockpitPreview";
import SampleFindingCard from "./home/SampleFindingCard";

/**
 * ────────────────────────────────────────────────────────────────────────────
 * Homepage orchestrator (Product-Grade Homepage Redesign).
 *
 * Owns the session + resume-review state and composes the page.  New section
 * components live under ./home/.  Increments 2–6 replace more of the legacy
 * tail block-by-block until it is empty; the tail stays rendered so the
 * Playwright contracts stay green at every increment boundary.
 * ────────────────────────────────────────────────────────────────────────────
 */

const reviewTracks = [
  {
    name: "Azure",
    status: "Available today",
    body: "Azure architecture review intelligence aligned to Azure Well-Architected Framework, Microsoft Cloud Adoption Framework, Azure Landing Zone principles, Zero Trust, and Microsoft Learn-backed guidance.",
    href: "/arb",
    available: true,
    logo: "/cloud-azure.svg",
  },
  {
    name: "AWS",
    status: "Planned",
    body: "Future review track intended for AWS Well-Architected and AWS service baseline alignment.",
    available: false,
    logo: "/cloud-aws.png",
  },
  {
    name: "Google Cloud",
    status: "Planned",
    body: "Future review track intended for Google Cloud Architecture Framework and Google Cloud service baseline alignment.",
    available: false,
    logo: "/cloud-gcp.svg",
  },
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

  const resumeLink =
    signedIn && latestReview && hasValidReviewId(latestReview) ? getStepHref(latestReview) : null;

  return (
    <main className="review-intel-home">
      <HeroSection
        getStartedHref={getStartedHref}
        resumeLink={resumeLink}
        resumeLabel={latestReview?.projectName ?? null}
        resumeStatus={latestReview?.workflowState ?? null}
      />
      <PlatformValueCards />
      <WorkflowDiagram />
      <ReviewCockpitPreview />
      <SampleFindingCard />
      <LegacyHomeTail getStartedHref={getStartedHref} />
    </main>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// LegacyHomeTail — remaining pre-redesign JSX blocks that later increments
// will replace section by section.  Not exported; lives in the same module so
// the orchestrator can drop it in one edit when it is empty.
// ────────────────────────────────────────────────────────────────────────────

function LegacyHomeTail({ getStartedHref }: { getStartedHref: string }) {
  return (
    <>
      <section className="review-section" aria-labelledby="tracks-title">
        <div className="review-section-head">
          <p className="review-eyebrow">Current and future tracks</p>
          <h2 id="tracks-title">Review tracks</h2>
        </div>
        <div className="review-card-grid review-card-grid-3">
          {reviewTracks.map((track) => {
            const content = (
              <>
                <div className="review-track-head">
                  <img src={track.logo} alt={`${track.name} logo`} className="review-track-logo" />
                  <span className={`review-status-badge${track.available ? " review-status-badge-live" : " review-status-badge-planned"}`}>{track.status}</span>
                </div>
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

      <section className="review-final-cta" aria-labelledby="final-cta-title">
        <h2 id="final-cta-title">Make every cloud architecture review more consistent, evidence-based, and easier to defend.</h2>
        <div className="review-hero-actions">
          <a href={getStartedHref} className="review-btn review-btn-primary">Start Azure Review</a>
          <a href="/services" className="review-btn review-btn-secondary">Open Azure Service Explorer</a>
        </div>
      </section>
    </>
  );
}
