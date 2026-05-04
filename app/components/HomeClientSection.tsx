"use client";

import { useAuthSession } from "@/components/auth-session-provider";
import { useEffect, useRef, useState } from "react";
import { createArbReview, listArbReviews, uploadArbFiles } from "@/arb/api";
import { getArbStepHref } from "@/arb/routes";
import type { ArbReviewSummary } from "@/arb/types";
import { SUPPORTED_ARB_UPLOAD_EXTENSIONS } from "@/components/arb/upload-extensions";
import { buildPrimaryLoginUrl } from "@/lib/review-cloud";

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
  const [analyzing, setAnalyzing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisSummary, setAnalysisSummary] = useState<string | null>(null);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const getStartedHref = signedIn ? "/arb" : buildPrimaryLoginUrl("/arb");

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

  async function analyzeForSummary(file: File): Promise<string> {
    const formData = new FormData();
    formData.append("file", file);

    const response = await fetch("/api/analyze", {
      method: "POST",
      body: formData,
    });

    const payload = (await response.json().catch(() => ({}))) as { summary?: string; error?: string };
    if (!response.ok) {
      throw new Error(payload.error || "AI analysis failed. Please try again.");
    }
    return (payload.summary || "").trim();
  }

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const selectedFiles = Array.from(fileList);
    try {
      setAnalyzing(true);
      setUploadError(null);
      setAnalysisError(null);
      setAnalysisSummary(null);
      setPendingFiles(selectedFiles);

      const summary = await analyzeForSummary(selectedFiles[0]);
      setAnalysisSummary(summary || "No readable text was found in the uploaded file.");
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : "AI analysis failed — please try again.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function continueWithUpload() {
    if (pendingFiles.length === 0) return;
    try {
      setUploading(true);
      setUploadError(null);
      const firstName = pendingFiles[0].name.replace(/\.[^.]+$/, "").slice(0, 80);
      const review = await createArbReview({ projectName: firstName || "Architecture Review", customerName: "" });
      await uploadArbFiles({ reviewId: review.reviewId, files: pendingFiles });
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

        {/* Headline + ARB definition */}
        <h1 className="impact-headline">
          Architecture Review Board<br />
          <span className="hero-headline-accent">assessments, simplified.</span>
        </h1>

        {/* ARB definition — for first-time visitors */}
        <p className="hero-arb-definition">
          <span className="hero-arb-pill">ARB</span>
          The governance checkpoint that validates cloud designs against security, reliability,
          cost, and compliance — before a solution goes to production.
        </p>

        {/* Tagline */}
        <p className="hero-tagline">
          Evidence-grounded &nbsp;·&nbsp; Human-led decisions &nbsp;·&nbsp; Board-ready output
        </p>

        {/* Framework trust badges */}
        <div className="hero-framework-badges">
          {["Azure WAF", "CAF", "ALZ", "Microsoft Learn", "Zero Trust"].map((fw) => (
            <span key={fw} className="hero-fw-badge">{fw}</span>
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
            ) : analyzing ? (
              <>
                <span className="hero-upload-icon"><svg width="24" height="24" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.5"/><path d="M8 12h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg></span>
                <p className="hero-upload-title">Analyzing document with Azure AI…</p>
                <p className="hero-upload-sub">Generating an extraction summary before creating your review.</p>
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
                {analysisError && <p className="arb-upload-error">{analysisError}</p>}
                {analysisSummary && (
                  <div style={{ marginTop: 16 }}>
                    <p className="hero-upload-title" style={{ marginBottom: 8 }}>AI summary</p>
                    <p className="hero-upload-sub" style={{ marginBottom: 12 }}>{analysisSummary}</p>
                    <button
                      type="button"
                      className="impact-btn impact-btn-primary"
                      onClick={() => { void continueWithUpload(); }}
                      disabled={uploading || pendingFiles.length === 0}
                    >
                      Continue with review
                    </button>
                  </div>
                )}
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
        <h2 className="hero-how-title">Four steps to a board-ready ARB assessment</h2>
        <div className="hero-steps">
          {[
            {
              n: "01",
              icon: (
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke="currentColor" strokeWidth="1.5"/>
                  <path d="M14 2v6h6" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/>
                  <path d="M12 17v-5M9.5 15l2.5-2.5 2.5 2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              ),
              title: "Upload your design pack",
              desc: "PDF, DOCX, PPTX, diagrams, IaC, notebooks — drag and drop or browse.",
            },
            {
              n: "02",
              icon: (
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.5"/>
                  <path d="m16.5 16.5 4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                  <path d="M8 11h6M11 8v6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                </svg>
              ),
              title: "Automated analysis surfaces findings",
              desc: "Evidence-linked findings across 7 WAF domains in under 10 minutes.",
            },
            {
              n: "03",
              icon: (
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M12 2L3 7v5c0 5.25 3.9 10.2 9 11.4C17.1 22.2 21 17.25 21 12V7L12 2z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/>
                  <path d="m9 12 2 2 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              ),
              title: "Reviewer edits and approves",
              desc: "Accept, override, or reject each finding. You own the decision.",
            },
            {
              n: "04",
              icon: (
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke="currentColor" strokeWidth="1.5"/>
                  <path d="M14 2v6h6" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/>
                  <path d="M9 12h6M9 16h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                  <path d="M16 14l2 2-2 2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              ),
              title: "Export board-ready pack",
              desc: "Scorecard, findings, and actions exported as CSV, HTML, or Markdown.",
            },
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

      <div className="home-cta-strip-actions">
        <a href={getStartedHref} className="impact-btn impact-btn-primary hero-cta-primary">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{marginRight:7}}>
            <path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          Get Started
        </a>
        <a href="/demo" className="impact-btn hero-cta-secondary">
          <svg width="15" height="15" viewBox="0 0 15 15" fill="none" style={{marginRight:6}}>
            <path d="M5 3l6 4.5L5 12V3z" fill="currentColor"/>
          </svg>
          View Live Demo
        </a>
      </div>
    </main>
  );
}
