"use client";

import { useAuthSession } from "@/components/auth-session-provider";
import { useEffect, useRef, useState } from "react";
import { createArbReview, listArbReviews, uploadArbFiles } from "@/arb/api";
import { getArbStepHref } from "@/arb/routes";
import type { ArbReviewSummary } from "@/arb/types";
import { SUPPORTED_ARB_ANALYZE_EXTENSIONS } from "@/components/arb/upload-extensions";
import { buildPrimaryLoginUrl } from "@/lib/review-cloud";
import { trackArbEvent } from "@/lib/telemetry";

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
  const pageViewTrackedRef = useRef(false);
  const getStartedHref = signedIn ? "/arb" : buildPrimaryLoginUrl("/arb");
  const canUpload = resolved && signedIn;
  const uploadZoneClassName = [
    "hero-upload-zone",
    !resolved ? "hero-upload-zone--loading" : "",
    resolved && !signedIn ? "hero-upload-zone--signin" : "",
    dropActive ? "hero-upload-zone--active" : "",
    uploading ? "hero-upload-zone--uploading" : "",
  ].filter(Boolean).join(" ");

  useEffect(() => {
    let active = true;
    if (!resolved) {
      return () => { active = false; };
    }

    if (!pageViewTrackedRef.current) {
      trackArbEvent({ name: "arb_page_view", properties: { page: "home" } });
      pageViewTrackedRef.current = true;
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
      trackArbEvent({ name: "arb_review_started", properties: { fileCount: String(selectedFiles.length), fileName: selectedFiles[0]?.name ?? "" } });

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

        {/* Upload zone */}
        <div
          className={uploadZoneClassName}
          onDragOver={(e) => {
            if (!canUpload || uploading || analyzing) return;
            e.preventDefault();
            setDropActive(true);
          }}
          onDragLeave={() => setDropActive(false)}
          onDrop={(e) => {
            if (!canUpload || uploading || analyzing) return;
            e.preventDefault();
            setDropActive(false);
            void handleFiles(e.dataTransfer.files);
          }}
          aria-busy={!resolved || uploading || analyzing}
          aria-label={canUpload ? "Upload architecture documents" : "Architecture document upload"}
        >
          {!resolved ? (
            <>
              <span className="hero-upload-icon"><svg width="24" height="24" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.5"/><path d="M8 12h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg></span>
              <p className="hero-upload-title">Preparing secure upload…</p>
              <p className="hero-upload-sub">Checking your session before document intake opens.</p>
            </>
          ) : !signedIn ? (
            <>
              <span className="hero-upload-icon"><svg width="28" height="28" viewBox="0 0 24 24" fill="none"><path d="M12 3 4 6.5v5.25c0 4.25 3.35 8.2 8 9.25 4.65-1.05 8-5 8-9.25V6.5L12 3Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/><path d="M9 12l2 2 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg></span>
              <p className="hero-upload-title">Sign in to upload architecture docs</p>
              <p className="hero-upload-sub">Secure upload, extraction, findings, and board exports require a signed-in workspace.</p>
              <a href={getStartedHref} className="impact-btn impact-btn-primary hero-upload-cta">Sign in to upload</a>
            </>
          ) : (
            <>
            <label htmlFor="file-upload" className="arb-upload-label">
              <span className="arb-upload-icon">
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M4 4a2 2 0 0 1 2-2h4.586a1 1 0 0 1 .707.293l4.414 4.414a1 1 0 0 1 .293.707V16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4Z" stroke="currentColor" strokeWidth="1.5" fill="none"/><path d="M10 2v5h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/><path d="M8 13l2-2 2 2M10 11v4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
              </span>
              <span>Upload Architecture Docs</span>
              <input id="file-upload" ref={fileInputRef} type="file" multiple
                accept={SUPPORTED_ARB_ANALYZE_EXTENSIONS.join(",")}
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
                  <span className="arb-upload-helper-text">PDF · DOCX · PPTX · XLSX · TXT · HTML · Images</span>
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
            </>
          )}
        </div>

        {/* Guest explainer - unauthenticated visitors */}
        {resolved && !signedIn && (
          <div className="hero-guest-explainer">
            <h2 className="hero-guest-title">What is the ARB?</h2>
            <p className="hero-guest-body">
              The Architecture Review Board validates cloud designs against the Azure Well-Architected
              Framework before production - ensuring security, reliability, and cost efficiency.
            </p>
            <a href={getStartedHref} className="impact-btn impact-btn-primary">
              Sign in to get started
            </a>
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

      {/* ── ARB SHOWCASE STRIP ── */}
      <section className="arb-showcase-strip">
        <div className="arb-showcase-inner">

          {/* Left — live dashboard mockup */}
          <div className="arb-showcase-visual">
            <svg className="arb-mock-ui" viewBox="0 0 520 320" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <defs>
                <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#0078D4"/>
                  <stop offset="100%" stopColor="#00B7C3"/>
                </linearGradient>
                <linearGradient id="bgGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0D1B2E"/>
                  <stop offset="100%" stopColor="#091525"/>
                </linearGradient>
              </defs>

              {/* Card bg */}
              <rect width="520" height="320" rx="14" fill="url(#bgGrad)"/>

              {/* Top chrome bar */}
              <rect width="520" height="44" rx="14" fill="#0F1E35"/>
              <rect y="30" width="520" height="14" fill="#0F1E35"/>
              <circle cx="18" cy="22" r="5" fill="#FF5F57"/>
              <circle cx="34" cy="22" r="5" fill="#FFBD2E"/>
              <circle cx="50" cy="22" r="5" fill="#28CA41"/>
              <rect x="68" y="13" width="240" height="18" rx="5" fill="#1A3050"/>
              <text x="188" y="25" fill="#8CA3BF" fontSize="7" textAnchor="middle" fontFamily="Segoe UI, sans-serif">Rackspace · Healthcare Platform v2 · ARB Review</text>
              <rect x="316" y="13" width="60" height="18" rx="5" fill="#0078D4" opacity="0.9"/>
              <rect x="382" y="13" width="60" height="18" rx="5" fill="#1A3050"/>
              <rect x="448" y="13" width="56" height="18" rx="5" fill="#1A3050"/>

              {/* === Left panel: Score === */}
              <rect x="12" y="52" width="150" height="256" rx="10" fill="#0F1E35"/>
              {/* Section label */}
              <text x="87" y="73" fill="#506A85" fontSize="7" fontWeight="700" textAnchor="middle" letterSpacing="1" fontFamily="Segoe UI, sans-serif">WAF ASSESSMENT</text>
              {/* Score ring track */}
              <circle cx="87" cy="138" r="48" stroke="#1E3A5A" strokeWidth="11"/>
              {/* Score ring 82% — circumference ≈289, 82%=237, gap=52 */}
              <circle cx="87" cy="138" r="48" stroke="url(#ringGrad)" strokeWidth="11"
                strokeDasharray="237 52" strokeLinecap="round"
                transform="rotate(-90 87 138)"/>
              <text x="87" y="131" fill="white" fontSize="28" fontWeight="800" textAnchor="middle" fontFamily="Segoe UI, sans-serif">82</text>
              <text x="87" y="147" fill="#8CA3BF" fontSize="7.5" textAnchor="middle" letterSpacing="1" fontFamily="Segoe UI, sans-serif">WAF SCORE</text>
              {/* Status badge */}
              <rect x="51" y="198" width="72" height="20" rx="10" fill="#00B7C3" opacity="0.18"/>
              <text x="87" y="212" fill="#00C8D5" fontSize="8.5" fontWeight="700" textAnchor="middle" fontFamily="Segoe UI, sans-serif">APPROVED</text>
              <text x="87" y="232" fill="#8CA3BF" fontSize="7" textAnchor="middle" fontFamily="Segoe UI, sans-serif">3 conditions to close</text>
              <text x="87" y="252" fill="#506A85" fontSize="7" textAnchor="middle" fontFamily="Segoe UI, sans-serif">14 findings · 7 WAF pillars</text>
              {/* Export button */}
              <rect x="22" y="270" width="130" height="26" rx="7" fill="#0078D4" opacity="0.85"/>
              <text x="87" y="287" fill="white" fontSize="8" fontWeight="600" textAnchor="middle" fontFamily="Segoe UI, sans-serif">Export Board Pack →</text>

              {/* === Middle panel: Findings === */}
              <rect x="170" y="52" width="175" height="256" rx="10" fill="#0F1E35"/>
              <text x="182" y="73" fill="#506A85" fontSize="7" fontWeight="700" letterSpacing="1" fontFamily="Segoe UI, sans-serif">FINDINGS  14</text>
              {/* F1 HIGH */}
              <rect x="180" y="80" width="155" height="28" rx="6" fill="#1A3050"/>
              <circle cx="192" cy="94" r="4" fill="#FF6B6B"/>
              <text x="203" y="90" fill="#D4E4F7" fontSize="7.5" fontFamily="Segoe UI, sans-serif">No geo-redundant backup</text>
              <text x="203" y="102" fill="#8CA3BF" fontSize="6.5" fontFamily="Segoe UI, sans-serif">Reliability · HIGH</text>
              {/* F2 HIGH */}
              <rect x="180" y="113" width="155" height="28" rx="6" fill="#1A3050"/>
              <circle cx="192" cy="127" r="4" fill="#FF6B6B"/>
              <text x="203" y="123" fill="#D4E4F7" fontSize="7.5" fontFamily="Segoe UI, sans-serif">Overprivileged identities</text>
              <text x="203" y="135" fill="#8CA3BF" fontSize="6.5" fontFamily="Segoe UI, sans-serif">Security · HIGH</text>
              {/* F3 MEDIUM */}
              <rect x="180" y="146" width="155" height="28" rx="6" fill="#1A3050"/>
              <circle cx="192" cy="160" r="4" fill="#FFB347"/>
              <text x="203" y="156" fill="#D4E4F7" fontSize="7.5" fontFamily="Segoe UI, sans-serif">Missing cost budget alerts</text>
              <text x="203" y="168" fill="#8CA3BF" fontSize="6.5" fontFamily="Segoe UI, sans-serif">Cost Optimization · MED</text>
              {/* F4 MEDIUM */}
              <rect x="180" y="179" width="155" height="28" rx="6" fill="#1A3050"/>
              <circle cx="192" cy="193" r="4" fill="#FFB347"/>
              <text x="203" y="189" fill="#D4E4F7" fontSize="7.5" fontFamily="Segoe UI, sans-serif">No APM instrumentation</text>
              <text x="203" y="201" fill="#8CA3BF" fontSize="6.5" fontFamily="Segoe UI, sans-serif">Operational Excellence · MED</text>
              {/* F5 PASS */}
              <rect x="180" y="212" width="155" height="28" rx="6" fill="#0D2A1A"/>
              <circle cx="192" cy="226" r="4" fill="#28CA41"/>
              <text x="203" y="222" fill="#A8F0BE" fontSize="7.5" fontFamily="Segoe UI, sans-serif">Private endpoints enabled</text>
              <text x="203" y="234" fill="#5DBE7E" fontSize="6.5" fontFamily="Segoe UI, sans-serif">Security · PASS</text>
              <text x="257" y="263" fill="#506A85" fontSize="7" textAnchor="middle" fontFamily="Segoe UI, sans-serif">+ 9 more findings</text>
              {/* Approve / Override buttons */}
              <rect x="180" y="273" width="74" height="22" rx="6" fill="#0078D4" opacity="0.8"/>
              <text x="217" y="288" fill="white" fontSize="7.5" fontWeight="600" textAnchor="middle" fontFamily="Segoe UI, sans-serif">Accept All</text>
              <rect x="260" y="273" width="74" height="22" rx="6" fill="#1A3050"/>
              <text x="297" y="288" fill="#8CA3BF" fontSize="7.5" fontFamily="Segoe UI, sans-serif">Override</text>

              {/* === Right panel: WAF Domains === */}
              <rect x="353" y="52" width="155" height="256" rx="10" fill="#0F1E35"/>
              <text x="365" y="73" fill="#506A85" fontSize="7" fontWeight="700" letterSpacing="1" fontFamily="Segoe UI, sans-serif">WAF DOMAINS</text>
              {/* Reliability 65 */}
              <text x="365" y="96" fill="#8CA3BF" fontSize="7.5" fontFamily="Segoe UI, sans-serif">Reliability</text>
              <rect x="365" y="100" width="104" height="7" rx="3.5" fill="#1A3050"/>
              <rect x="365" y="100" width="68" height="7" rx="3.5" fill="#FF6B6B" opacity="0.75"/>
              <text x="472" y="108" fill="#D4E4F7" fontSize="7.5" textAnchor="end" fontFamily="Segoe UI, sans-serif">65</text>
              {/* Security 88 */}
              <text x="365" y="126" fill="#8CA3BF" fontSize="7.5" fontFamily="Segoe UI, sans-serif">Security</text>
              <rect x="365" y="130" width="104" height="7" rx="3.5" fill="#1A3050"/>
              <rect x="365" y="130" width="92" height="7" rx="3.5" fill="#28CA41" opacity="0.75"/>
              <text x="472" y="138" fill="#D4E4F7" fontSize="7.5" textAnchor="end" fontFamily="Segoe UI, sans-serif">88</text>
              {/* Performance 72 */}
              <text x="365" y="156" fill="#8CA3BF" fontSize="7.5" fontFamily="Segoe UI, sans-serif">Performance</text>
              <rect x="365" y="160" width="104" height="7" rx="3.5" fill="#1A3050"/>
              <rect x="365" y="160" width="75" height="7" rx="3.5" fill="#0078D4" opacity="0.8"/>
              <text x="472" y="168" fill="#D4E4F7" fontSize="7.5" textAnchor="end" fontFamily="Segoe UI, sans-serif">72</text>
              {/* Cost 81 */}
              <text x="365" y="186" fill="#8CA3BF" fontSize="7.5" fontFamily="Segoe UI, sans-serif">Cost Optimization</text>
              <rect x="365" y="190" width="104" height="7" rx="3.5" fill="#1A3050"/>
              <rect x="365" y="190" width="84" height="7" rx="3.5" fill="#0078D4" opacity="0.8"/>
              <text x="472" y="198" fill="#D4E4F7" fontSize="7.5" textAnchor="end" fontFamily="Segoe UI, sans-serif">81</text>
              {/* Operations 74 */}
              <text x="365" y="216" fill="#8CA3BF" fontSize="7.5" fontFamily="Segoe UI, sans-serif">Operational Excellence</text>
              <rect x="365" y="220" width="104" height="7" rx="3.5" fill="#1A3050"/>
              <rect x="365" y="220" width="77" height="7" rx="3.5" fill="#00B7C3" opacity="0.8"/>
              <text x="472" y="228" fill="#D4E4F7" fontSize="7.5" textAnchor="end" fontFamily="Segoe UI, sans-serif">74</text>
              {/* Experience 83 */}
              <text x="365" y="246" fill="#8CA3BF" fontSize="7.5" fontFamily="Segoe UI, sans-serif">Experience</text>
              <rect x="365" y="250" width="104" height="7" rx="3.5" fill="#1A3050"/>
              <rect x="365" y="250" width="86" height="7" rx="3.5" fill="#00B7C3" opacity="0.8"/>
              <text x="472" y="258" fill="#D4E4F7" fontSize="7.5" textAnchor="end" fontFamily="Segoe UI, sans-serif">83</text>
              {/* Sustainability 70 */}
              <text x="365" y="276" fill="#8CA3BF" fontSize="7.5" fontFamily="Segoe UI, sans-serif">Sustainability</text>
              <rect x="365" y="280" width="104" height="7" rx="3.5" fill="#1A3050"/>
              <rect x="365" y="280" width="73" height="7" rx="3.5" fill="#28CA41" opacity="0.6"/>
              <text x="472" y="288" fill="#D4E4F7" fontSize="7.5" textAnchor="end" fontFamily="Segoe UI, sans-serif">70</text>
            </svg>
          </div>

          {/* Right — impact headline + metrics */}
          <div className="arb-showcase-stats">
            <p className="arb-showcase-eyebrow">ARB IN ACTION</p>
            <h2 className="arb-showcase-headline">
              From design pack to<br/>board-ready in minutes.
            </h2>
            <p className="arb-showcase-sub">
              Upload architecture documents. Receive evidence-grounded findings across all seven Azure WAF pillars. Reviewers decide. The board gets a scorecard.
            </p>

            <div className="arb-stat-grid">
              {[
                { value: "<10", label: "Minutes per review cycle" },
                { value: "7",   label: "WAF pillars auto-assessed" },
                { value: "100%", label: "Evidence-linked findings" },
                { value: "3",   label: "Export formats: CSV · HTML · MD" },
              ].map((s) => (
                <div key={s.label} className="arb-stat-item">
                  <span className="arb-stat-value">{s.value}</span>
                  <span className="arb-stat-label">{s.label}</span>
                </div>
              ))}
            </div>

            <div className="arb-waf-chips">
              {["Reliability","Security","Performance","Cost","Operations","Experience","Sustainability"].map((p) => (
                <span key={p} className="arb-waf-chip">{p}</span>
              ))}
            </div>
          </div>

        </div>
      </section>

      {/* ── HOW IT WORKS ── */}
      <section className="hero-how-section">
        <p className="hero-how-label">How it works</p>
        <h2 className="hero-how-title">Four steps to a board-ready ARB assessment</h2>
        <p className="hero-how-arb-note">
          <strong>ARB</strong> — Architecture Review Board, the governance checkpoint that validates cloud designs before they reach production.
        </p>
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
              desc: "PDF, DOCX, PPTX, diagrams, IaC, notebooks — drag and drop or browse. Convert legacy .ppt first.",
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
        <a href="/demo" className="impact-btn impact-btn-primary hero-cta-primary">
          <svg width="15" height="15" viewBox="0 0 15 15" fill="none" style={{marginRight:6}}>
            <path d="M5 3l6 4.5L5 12V3z" fill="currentColor"/>
          </svg>
          View Live Demo
        </a>
        <a href={getStartedHref} className="impact-btn hero-cta-secondary">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{marginRight:7}}>
            <path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          Get Started
        </a>
      </div>
    </main>
  );
}
