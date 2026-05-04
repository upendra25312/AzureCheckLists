"use client";

import { useAuthSession } from "@/components/auth-session-provider";
import { useEffect, useRef, useState } from "react";
import { createArbReview, listArbReviews, uploadArbFiles } from "@/arb/api";
import { getArbStepHref } from "@/arb/routes";
import type { ArbReviewSummary } from "@/arb/types";
import { SUPPORTED_ARB_UPLOAD_EXTENSIONS } from "@/components/arb/upload-extensions";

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
  const [dropActive, setDropActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    if (!resolved) {
      return () => { active = false; };
    }
    if (!principal) {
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

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    try {
      setUploading(true);
      setUploadError(null);
      const firstName = fileList[0].name.replace(/\.[^.]+$/, "").slice(0, 80);
      const review = await createArbReview({ projectName: firstName || "Architecture Review", customerName: "" });
      await uploadArbFiles({ reviewId: review.reviewId, files: Array.from(fileList) });
      window.location.href = getArbStepHref(review.reviewId, "upload", "upload-documents");
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed — please try again.");
      setUploading(false);
    }
  }

  return (
    <main className="impact-home">
      {/* ── HERO ── */}
      <section className="impact-section impact-section-hero">

        {/* Brand mark + kicker */}
        <div className="hero-brand-row">
          <img src="/logo.png" alt="Azure Review Assistant" className="hero-brand-mark" />
          <span className="impact-kicker">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><circle cx="6" cy="6" r="5" fill="#00B7C3" opacity="0.9"/><circle cx="6" cy="6" r="2.5" fill="#fff"/></svg>
            Architecture Reviews, Accelerated
          </span>
        </div>

        {/* Headline */}
        <h1 className="impact-headline">
          Your ARB review.<br />
          <span className="hero-headline-accent">In under 10 minutes.</span>
        </h1>

        {/* Punchy tagline */}
        <p className="hero-tagline">
          Draft findings &nbsp;·&nbsp; Human approval &nbsp;·&nbsp; No two-week wait
        </p>

        {/* Description */}
        <p className="impact-subline">
          Upload your design pack and get scored, evidence-linked findings grounded in the Azure Well-Architected Framework — ready for human review and board sign-off.
        </p>

        {/* CTA row */}
        <div className="hero-cta-row">
          {signedIn ? (
            <a href="/arb" className="impact-btn impact-btn-primary hero-cta-primary">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{marginRight:6}}><path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
              Start a Review
            </a>
          ) : (
            <a href="/api/auth/login" className="impact-btn impact-btn-primary hero-cta-primary">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{marginRight:6}}><path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
              Get Started Free
            </a>
          )}
          <a href="/demo" className="impact-btn hero-cta-secondary">
            <svg width="15" height="15" viewBox="0 0 15 15" fill="none" style={{marginRight:6}}><path d="M5 3l6 4.5L5 12V3z" fill="currentColor"/></svg>
            View Live Demo
          </a>
        </div>

        {/* Framework trust badges */}
        <div className="hero-framework-badges">
          {["Azure WAF", "CAF", "ALZ", "Microsoft Learn", "Zero Trust"].map((fw) => (
            <span key={fw} className="hero-fw-badge">{fw}</span>
          ))}
        </div>

        {/* Stats strip */}
        <div className="hero-stats-strip">
          {[
            { num: "< 10 min", label: "avg. review time" },
            { num: "7",        label: "WAF domains" },
            { num: "97/100",   label: "pilot ARB score" },
            { num: "< $15",    label: "per month" },
          ].map((s, i) => (
            <div key={i} className="hero-stats-group">
              {i > 0 && <div className="hero-stat-div" />}
              <div className="hero-stat">
                <span className="hero-stat-num">{s.num}</span>
                <span className="hero-stat-label">{s.label}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Upload zone — signed-in users */}
        {resolved && signedIn && (
          <div
            className={`hero-upload-zone${dropActive ? " hero-upload-zone--active" : ""}${uploading ? " hero-upload-zone--uploading" : ""}`}
            onDragOver={(e) => { e.preventDefault(); setDropActive(true); }}
            onDragLeave={() => setDropActive(false)}
            onDrop={(e) => { e.preventDefault(); setDropActive(false); void handleFiles(e.dataTransfer.files); }}
            aria-label="Upload architecture documents"
          >
            <label htmlFor="file-upload" className="arb-upload-label">
              <span className="arb-upload-icon">
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M4 4a2 2 0 0 1 2-2h4.586a1 1 0 0 1 .707.293l4.414 4.414a1 1 0 0 1 .293.707V16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4Z" stroke="currentColor" strokeWidth="1.5" fill="none"/><path d="M10 2v5h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/><path d="M8 13l2-2 2 2M10 11v4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
              </span>
              <span>Upload Architecture Docs</span>
              <input id="file-upload" ref={fileInputRef} type="file" multiple
                accept={SUPPORTED_ARB_UPLOAD_EXTENSIONS.join(",")}
                className="hero-upload-input" aria-label="Upload architecture review documents"
                disabled={uploading} style={{ display: "none" }}
                onChange={(e) => { void handleFiles(e.target.files); e.currentTarget.value = ""; }}
              />
            </label>
            {uploading ? (
              <>
                <span className="hero-upload-icon"><svg width="24" height="24" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.5"/><path d="M12 8v8M8 12h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg></span>
                <p className="hero-upload-title">Creating review and uploading…</p>
                <p className="hero-upload-sub">Taking you to the analysis workspace automatically.</p>
              </>
            ) : (
              <>
                <span className="hero-upload-icon"><svg width="28" height="28" viewBox="0 0 24 24" fill="none"><path d="M4 4a2 2 0 0 1 2-2h8.586a1 1 0 0 1 .707.293l4.414 4.414a1 1 0 0 1 .293.707V20a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4Z" stroke="currentColor" strokeWidth="1.5" fill="none"/><path d="M14 2v5h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/><path d="M9 15l3-3 3 3M12 12v6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg></span>
                <p className="hero-upload-title">Drop your HLD, SOW, or design pack here</p>
                <p className="hero-upload-sub arb-upload-helper">
                  or <span className="hero-upload-link">click to browse</span>
                  <br />
                  <span className="arb-upload-helper-text">PDF · DOCX · PPTX · XLSX · Images · IaC · Notebooks · Archives</span>
                </p>
                {uploadError && <p className="arb-upload-error">{uploadError}</p>}
              </>
            )}
          </div>
        )}

        {/* Continue card */}
        {signedIn && latestReview && (
          <a href={getStepHref(latestReview)} className="hero-continue-card">
            <span className="hero-continue-label">Continue where you left off</span>
            <span className="hero-continue-body">
              <span className="hero-continue-name">{latestReview.projectName}</span>
              <span className="hero-continue-state">{latestReview.workflowState}</span>
            </span>
            <span className="hero-continue-cta">Resume →</span>
          </a>
        )}
      </section>

      {/* ── HOW IT WORKS ── */}
      <section className="hero-how-section">
        <p className="hero-how-label">How it works</p>
        <div className="hero-steps">
          {[
            { n: "01", icon: "📄", title: "Upload your design pack", desc: "PDF, DOCX, PPTX, diagrams, IaC, notebooks — drag and drop or browse." },
            { n: "02", icon: "🤖", title: "AI drafts your findings", desc: "Evidence-linked findings across 7 WAF domains in under 10 minutes." },
            { n: "03", icon: "✏️", title: "Reviewer edits and approves", desc: "Accept, override, or reject each finding. You own the decision." },
            { n: "04", icon: "📋", title: "Export board-ready pack", desc: "Scorecard, findings, and actions exported as CSV, HTML, or Markdown." },
          ].map((step) => (
            <div key={step.n} className="hero-step-card">
              <span className="hero-step-num">{step.n}</span>
              <span className="hero-step-icon">{step.icon}</span>
              <strong className="hero-step-title">{step.title}</strong>
              <p className="hero-step-desc">{step.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
