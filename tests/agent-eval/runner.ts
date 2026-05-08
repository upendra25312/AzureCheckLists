/**
 * tests/agent-eval/runner.ts
 *
 * Agent evaluation runner for the Azure Review Assistant ARB agent.
 *
 * Reads cases.json, drives the ARB API through the full review lifecycle
 * (create → upload → extract → run-agent-review → get-findings), then
 * asserts that each case's expected findings, domains, WAF scores, and
 * hallucination guards are satisfied.
 *
 * Usage:
 *   tsx tests/agent-eval/runner.ts                  # run all cases
 *   tsx tests/agent-eval/runner.ts --case eval-001  # run one case
 *   tsx tests/agent-eval/runner.ts --dry-run        # validate JSON only
 *
 * Environment variables:
 *   ARB_BASE_URL   Base URL of the ARB API  (default: http://localhost:7071)
 *   ARB_API_KEY    Function key if required (default: empty)
 *   ARB_EVAL_AUTH  Set to "synthetic" to send an eval-only
 *                  x-ms-client-principal header for ARB authenticated routes.
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const ARB_BASE_URL = (process.env["ARB_BASE_URL"] ?? "http://localhost:7071").replace(/\/$/, "");
const ARB_API_KEY = process.env["ARB_API_KEY"] ?? "";
const ARB_EVAL_AUTH = process.env["ARB_EVAL_AUTH"] ?? "";
const ARB_CLIENT_PRINCIPAL = process.env["ARB_CLIENT_PRINCIPAL"] ?? "";
const ARB_EVAL_USER_ID = process.env["ARB_EVAL_USER_ID"] ?? "agent-eval-user";
const ARB_EVAL_USER_DETAILS = process.env["ARB_EVAL_USER_DETAILS"] ?? "agent-eval@local";

/** Poll interval in milliseconds when waiting for agent review completion. */
const POLL_INTERVAL_MS = 5_000;

/** Maximum time in milliseconds to wait for agent review completion per case. */
const MAX_POLL_MS = 600_000;

// ---------------------------------------------------------------------------
// Schema types
// ---------------------------------------------------------------------------

interface EvalCase {
  id: string;
  description: string;
  fixture: string;
  expected_findings: string[];
  expected_domains: string[];
  expected_min_score: number;
  expected_max_score: number;
  must_not_contain: string[];
  expected_severity_distribution: Record<string, number>;
}

interface ArbReviewSummary {
  reviewId: string;
  projectName: string;
  customerName: string;
  workflowState: string;
  overallScore: number | null;
  recommendation: string;
}

interface ArbFinding {
  findingId: string;
  severity: string;
  domain: string;
  title: string;
  findingStatement: string;
  whyItMatters?: string;
  recommendation?: string;
}

interface CheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

interface CaseResult {
  id: string;
  description: string;
  fixture: string;
  passed: boolean;
  checks: CheckResult[];
  durationMs: number;
  findingSummaries?: string[];
  error?: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildSyntheticClientPrincipal(): string {
  const principal = {
    identityProvider: "aad",
    userId: ARB_EVAL_USER_ID,
    userDetails: ARB_EVAL_USER_DETAILS,
    userRoles: ["anonymous", "authenticated"]
  };

  return Buffer.from(JSON.stringify(principal), "utf8").toString("base64");
}

function getClientPrincipalHeader(): string | null {
  if (ARB_CLIENT_PRINCIPAL) {
    return ARB_CLIENT_PRINCIPAL;
  }

  if (ARB_EVAL_AUTH.toLowerCase() === "synthetic") {
    return buildSyntheticClientPrincipal();
  }

  return null;
}

function addAuthHeaders(headers: Record<string, string>): Record<string, string> {
  if (ARB_API_KEY) {
    headers["x-functions-key"] = ARB_API_KEY;
  }

  const clientPrincipal = getClientPrincipalHeader();
  if (clientPrincipal) {
    headers["x-ms-client-principal"] = clientPrincipal;
  }

  return headers;
}

function buildHeaders(): Record<string, string> {
  return addAuthHeaders({
    Accept: "application/json",
    "Content-Type": "application/json"
  });
}

async function apiGet<T>(path: string): Promise<T> {
  const url = `${ARB_BASE_URL}${path}`;
  const res = await fetch(url, { method: "GET", headers: buildHeaders(), cache: "no-store" } as RequestInit);
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`GET ${url} returned ${res.status}: ${text}`);
  }
  return res.json() as Promise<T>;
}

async function apiPost<T>(path: string, body?: unknown): Promise<T> {
  const url = `${ARB_BASE_URL}${path}`;
  const headers = buildHeaders();
  const res = await fetch(url, {
    method: "POST",
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  } as RequestInit);
  if (!res.ok && res.status !== 202) {
    const text = await res.text().catch(() => "");
    throw new Error(`POST ${url} returned ${res.status}: ${text}`);
  }
  return res.json() as Promise<T>;
}

async function apiDelete(path: string): Promise<void> {
  const url = `${ARB_BASE_URL}${path}`;
  const headers = addAuthHeaders({ Accept: "application/json" });
  const res = await fetch(url, { method: "DELETE", headers } as RequestInit);
  if (!res.ok) {
    // Log but do not throw — cleanup should never mask a test failure.
    console.warn(`  [warn] DELETE ${url} returned ${res.status} during cleanup`);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Upload a fixture file to the ARB review using multipart/form-data.
 * Returns the response body.
 */
async function uploadFixture(reviewId: string, fixturePath: string): Promise<unknown> {
  const url = `${ARB_BASE_URL}/api/arb/reviews/${reviewId}/uploads`;
  const fileBuffer = fs.readFileSync(fixturePath);
  const fileName = path.basename(fixturePath);

  // Determine MIME type from extension
  const ext = path.extname(fileName).toLowerCase();
  const mimeType =
    ext === ".pdf"
      ? "application/pdf"
      : ext === ".docx"
        ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        : "application/octet-stream";

  // Use FormData via the Node.js built-in (Node 20+)
  const form = new FormData();
  const blob = new Blob([fileBuffer], { type: mimeType });
  form.append("files", blob, fileName);

  const headers = addAuthHeaders({ Accept: "application/json" });

  const res = await fetch(url, { method: "POST", headers, body: form } as RequestInit);
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Upload to ${url} returned ${res.status}: ${text}`);
  }
  return res.json();
}

/**
 * Poll /agent-status until the review completes or fails.
 */
async function pollUntilComplete(reviewId: string): Promise<{
  agentReviewCompleted: boolean;
  findingsCount: number;
  overallScore: number | null;
  recommendation: string;
}> {
  const deadline = Date.now() + MAX_POLL_MS;

  while (Date.now() < deadline) {
    await sleep(POLL_INTERVAL_MS);

    let status: {
      status: string;
      agentReviewCompleted?: boolean;
      findingsCount?: number;
      recommendation?: string;
      overallScore?: number | null;
      error?: string;
    };

    try {
      status = await apiGet<typeof status>(
        `/api/arb/reviews/${reviewId}/agent-status`
      );
    } catch {
      // Transient error — keep polling
      continue;
    }

    if (status.status === "completed") {
      return {
        agentReviewCompleted: status.agentReviewCompleted ?? true,
        findingsCount: status.findingsCount ?? 0,
        overallScore: status.overallScore ?? null,
        recommendation: status.recommendation ?? "Unknown"
      };
    }

    if (status.status === "failed") {
      throw new Error(status.error ?? "Agent review failed with unknown error.");
    }

    // status is "running" or "idle" — continue polling
  }

  throw new Error(
    `Agent review for review ${reviewId} did not complete within ${MAX_POLL_MS / 1000}s.`
  );
}

// ---------------------------------------------------------------------------
// Assertion helpers
// ---------------------------------------------------------------------------

/**
 * Check that every keyword in expectedKeywords appears in at least one
 * finding's title or findingStatement (case-insensitive substring match).
 */
function checkExpectedFindings(
  findings: ArbFinding[],
  expectedKeywords: string[]
): CheckResult {
  const serialised = findings
    .map((f) => `${f.title} ${f.findingStatement}`)
    .join(" ")
    .toLowerCase();

  const missing = expectedKeywords.filter(
    (kw) => !serialised.includes(kw.toLowerCase())
  );

  return {
    name: "expected_findings",
    passed: missing.length === 0,
    detail:
      missing.length === 0
        ? `All ${expectedKeywords.length} keyword(s) found in findings.`
        : `Missing keyword(s): ${missing.join(", ")}`
  };
}

/**
 * Check that every required WAF domain appears in at least one finding.
 */
function checkExpectedDomains(
  findings: ArbFinding[],
  expectedDomains: string[]
): CheckResult {
  const actualDomains = new Set(findings.map((f) => normalizeDomain(f.domain)));

  const missing = expectedDomains.filter(
    (d) => !actualDomains.has(normalizeDomain(d))
  );

  return {
    name: "expected_domains",
    passed: missing.length === 0,
    detail:
      missing.length === 0
        ? `All domain(s) found: ${expectedDomains.join(", ")}`
        : `Domain(s) not found in findings: ${missing.join(", ")}. Actual: ${[...actualDomains].join(", ")}`
  };
}

function normalizeDomain(value: string): string {
  const normalized = String(value ?? "").trim().toLowerCase();
  const aliases: Record<string, string> = {
    cost: "Cost Optimization",
    "cost optimisation": "Cost Optimization",
    "cost optimization": "Cost Optimization",
    operations: "Operational Excellence",
    "operational excellence": "Operational Excellence",
    reliability: "Reliability",
    "reliability and resilience": "Reliability",
    security: "Security",
    governance: "Operational Excellence",
    performance: "Performance Efficiency",
    "performance efficiency": "Performance Efficiency"
  };

  return aliases[normalized] ?? String(value ?? "").trim();
}

/**
 * Check that the overall WAF score is within the expected range.
 */
function checkScore(
  overallScore: number | null,
  minScore: number,
  maxScore: number
): CheckResult {
  if (overallScore === null) {
    return {
      name: "score_range",
      passed: false,
      detail: "overallScore is null — agent review may not have produced a scorecard."
    };
  }

  const passed = overallScore >= minScore && overallScore <= maxScore;
  return {
    name: "score_range",
    passed,
    detail: passed
      ? `Score ${overallScore} is within [${minScore}, ${maxScore}].`
      : `Score ${overallScore} is outside expected range [${minScore}, ${maxScore}].`
  };
}

/**
 * Check that none of the hallucination-guard strings appear in the serialised
 * output of all findings (case-insensitive).
 */
function checkMustNotContain(
  findings: ArbFinding[],
  mustNotContain: string[]
): CheckResult {
  const serialised = JSON.stringify(findings).toLowerCase();

  const found = mustNotContain.filter((s) =>
    serialised.includes(s.toLowerCase())
  );

  return {
    name: "must_not_contain",
    passed: found.length === 0,
    detail:
      found.length === 0
        ? "No hallucination-guard strings detected."
        : `Hallucination guard triggered — found: ${found.join(", ")}`
  };
}

/**
 * Check that expected severity signals are present.
 * Positive counts are minimums; zero Critical/High counts are strict absence
 * guards so positive fixtures cannot regress into blocker findings.
 */
function checkSeverityDistribution(
  findings: ArbFinding[],
  expected: Record<string, number>
): CheckResult {
  // Normalise severity to uppercase for comparison
  const actual: Record<string, number> = {};
  for (const f of findings) {
    const key = f.severity.toUpperCase();
    actual[key] = (actual[key] ?? 0) + 1;
  }

  const violations: string[] = [];
  for (const [sev, expectedCount] of Object.entries(expected)) {
    const severity = sev.toUpperCase();
    const actualCount = actual[severity] ?? 0;

    if (expectedCount === 0 && (severity === "CRITICAL" || severity === "HIGH")) {
      if (actualCount !== 0) {
        violations.push(`${sev}: expected no blocker findings, got ${actualCount}`);
      }
      continue;
    }

    if (expectedCount > 0 && actualCount < expectedCount) {
      violations.push(`${sev}: expected at least ${expectedCount}, got ${actualCount}`);
    }
  }

  const detail =
    violations.length === 0
      ? `Severity expectations satisfied. Actual: ${JSON.stringify(actual)}`
      : `Severity mismatches: ${violations.join("; ")}. Actual: ${JSON.stringify(actual)}`;

  return {
    name: "severity_distribution",
    passed: violations.length === 0,
    detail
  };
}

// ---------------------------------------------------------------------------
// Dry-run validator
// ---------------------------------------------------------------------------

function validateCasesJson(cases: EvalCase[]): void {
  const ids = new Set<string>();

  for (const c of cases) {
    if (!c.id || typeof c.id !== "string") {
      throw new Error(`Case is missing a valid 'id' field: ${JSON.stringify(c)}`);
    }
    if (ids.has(c.id)) {
      throw new Error(`Duplicate case id: ${c.id}`);
    }
    ids.add(c.id);

    if (!c.description || typeof c.description !== "string") {
      throw new Error(`[${c.id}] Missing or invalid 'description'.`);
    }
    if (!c.fixture || typeof c.fixture !== "string") {
      throw new Error(`[${c.id}] Missing or invalid 'fixture'.`);
    }
    if (!Array.isArray(c.expected_findings)) {
      throw new Error(`[${c.id}] 'expected_findings' must be an array.`);
    }
    if (!Array.isArray(c.expected_domains)) {
      throw new Error(`[${c.id}] 'expected_domains' must be an array.`);
    }
    if (typeof c.expected_min_score !== "number" || typeof c.expected_max_score !== "number") {
      throw new Error(`[${c.id}] 'expected_min_score' and 'expected_max_score' must be numbers.`);
    }
    if (c.expected_min_score > c.expected_max_score) {
      throw new Error(
        `[${c.id}] 'expected_min_score' (${c.expected_min_score}) must be <= 'expected_max_score' (${c.expected_max_score}).`
      );
    }
    if (!Array.isArray(c.must_not_contain)) {
      throw new Error(`[${c.id}] 'must_not_contain' must be an array.`);
    }
    if (
      typeof c.expected_severity_distribution !== "object" ||
      c.expected_severity_distribution === null ||
      Array.isArray(c.expected_severity_distribution)
    ) {
      throw new Error(`[${c.id}] 'expected_severity_distribution' must be an object.`);
    }
  }

  console.log(`[dry-run] cases.json is valid — ${cases.length} case(s) defined.`);
}

// ---------------------------------------------------------------------------
// Single-case execution
// ---------------------------------------------------------------------------

async function runCase(
  evalCase: EvalCase,
  fixturesDir: string
): Promise<CaseResult> {
  const start = Date.now();
  const checks: CheckResult[] = [];
  let reviewId: string | null = null;

  try {
    // 1. Create a temporary ARB review
    const createPayload = await apiPost<{ review: ArbReviewSummary }>(
      "/api/arb/reviews",
      {
        projectName: `[eval] ${evalCase.id}`,
        customerName: "AgentEval",
        projectCode: evalCase.id
      }
    );
    reviewId = createPayload.review.reviewId;

    // 2. Upload the fixture document
    const fixturePath = path.join(fixturesDir, evalCase.fixture);
    if (!fs.existsSync(fixturePath)) {
      throw new Error(
        `Fixture file not found: ${fixturePath}. ` +
          `Place the fixture in tests/agent-eval/fixtures/ and re-run.`
      );
    }
    await uploadFixture(reviewId, fixturePath);

    // 3. Trigger extraction
    await apiPost(`/api/arb/reviews/${reviewId}/extract`);

    // 4. Trigger agent review (fire-and-forget — returns 202)
    await apiPost(`/api/arb/reviews/${reviewId}/run-agent-review`);

    // 5. Poll for completion
    const agentResult = await pollUntilComplete(reviewId);

    // 6. Retrieve findings
    const findingsPayload = await apiGet<{ findings: ArbFinding[] }>(
      `/api/arb/reviews/${reviewId}/findings`
    );
    const findings = findingsPayload.findings;

    const findingSummaries = findings.map(
      (finding) => `[${finding.severity}] ${finding.domain} - ${finding.title}`
    );

    // 7. Resolve overallScore. Prefer the agent-status score because
    // /scorecard rebuilds a UI-derived scorecard from findings.
    let overallScore: number | null = agentResult.overallScore;
    if (overallScore === null) {
      try {
        const scorePayload = await apiGet<{ scorecard: { overallScore: number | null } }>(
          `/api/arb/reviews/${reviewId}/scorecard`
        );
        overallScore = scorePayload.scorecard?.overallScore ?? agentResult.overallScore;
      } catch {
        // Scorecard may not be available — keep score from agent-status
      }
    }

    // 8. Run assertions
    checks.push(checkExpectedFindings(findings, evalCase.expected_findings));
    checks.push(checkExpectedDomains(findings, evalCase.expected_domains));
    checks.push(checkScore(overallScore, evalCase.expected_min_score, evalCase.expected_max_score));
    checks.push(checkMustNotContain(findings, evalCase.must_not_contain));
    checks.push(
      checkSeverityDistribution(findings, evalCase.expected_severity_distribution)
    );

    const allPassed = checks.every((c) => c.passed);

    return {
      id: evalCase.id,
      description: evalCase.description,
      fixture: evalCase.fixture,
      passed: allPassed,
      checks,
      findingSummaries,
      durationMs: Date.now() - start
    };
  } catch (err) {
    return {
      id: evalCase.id,
      description: evalCase.description,
      fixture: evalCase.fixture,
      passed: false,
      checks,
      durationMs: Date.now() - start,
      error: err instanceof Error ? err.message : String(err)
    };
  } finally {
    // Always clean up the temporary review
    if (reviewId) {
      await apiDelete(`/api/arb/reviews/${reviewId}`);
    }
  }
}

// ---------------------------------------------------------------------------
// Report rendering
// ---------------------------------------------------------------------------

function renderReport(results: CaseResult[]): void {
  const passed = results.filter((r) => r.passed).length;
  const failed = results.length - passed;

  console.log("\n" + "=".repeat(70));
  console.log("AGENT EVALUATION REPORT");
  console.log("=".repeat(70));

  for (const result of results) {
    const status = result.passed ? "PASS" : "FAIL";
    const durationSec = (result.durationMs / 1000).toFixed(1);
    console.log(
      `\n[${status}] ${result.id}  (${durationSec}s)  fixture: ${result.fixture}`
    );
    console.log(`  ${result.description}`);

    if (result.error) {
      console.log(`  ERROR: ${result.error}`);
    }

    for (const check of result.checks) {
      const checkStatus = check.passed ? "  ok" : "  FAIL";
      console.log(`    ${checkStatus}  [${check.name}]  ${check.detail}`);
    }

    if (!result.passed && result.findingSummaries?.length) {
      console.log("    findings:");
      for (const summary of result.findingSummaries.slice(0, 10)) {
        console.log(`      - ${summary}`);
      }
    }
  }

  console.log("\n" + "=".repeat(70));
  console.log(`SUMMARY  ${passed} passed / ${failed} failed / ${results.length} total`);
  console.log("=".repeat(70) + "\n");
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const isDryRun = args.includes("--dry-run");
  const caseFlag = args.indexOf("--case");
  const targetCaseId = caseFlag !== -1 ? args[caseFlag + 1] : null;
  const firstFlag = args.indexOf("--first");
  const firstCount = firstFlag !== -1 ? Number(args[firstFlag + 1]) : null;

  const casesPath = path.resolve(__dirname, "cases.json");
  if (!fs.existsSync(casesPath)) {
    console.error(`[error] cases.json not found at ${casesPath}`);
    process.exit(1);
  }

  const allCases: EvalCase[] = JSON.parse(fs.readFileSync(casesPath, "utf-8")) as EvalCase[];

  // Always validate schema
  try {
    validateCasesJson(allCases);
  } catch (err) {
    console.error(`[error] cases.json validation failed: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }

  // Filter to a single case if --case was specified
  let casesToRun = allCases;
  if (targetCaseId) {
    casesToRun = allCases.filter((c) => c.id === targetCaseId);
    if (casesToRun.length === 0) {
      console.error(
        `[error] No case with id '${targetCaseId}' found in cases.json. ` +
          `Available: ${allCases.map((c) => c.id).join(", ")}`
      );
      process.exit(1);
    }
  }

  if (firstCount !== null) {
    if (!Number.isInteger(firstCount) || firstCount < 1) {
      console.error("[error] --first must be a positive integer.");
      process.exit(1);
    }
    casesToRun = casesToRun.slice(0, firstCount);
  }

  if (isDryRun) {
    // Dry-run: check fixture files exist
    const fixturesDir = path.resolve(__dirname, "fixtures");
    const missingFixtures: string[] = [];

    for (const c of casesToRun) {
      const fixturePath = path.join(fixturesDir, c.fixture);
      if (!fs.existsSync(fixturePath)) {
        missingFixtures.push(`  [${c.id}] ${c.fixture}`);
      }
    }

    if (missingFixtures.length > 0) {
      console.warn(
        `[dry-run] ${missingFixtures.length} fixture file(s) missing (expected in tests/agent-eval/fixtures/):`
      );
      for (const m of missingFixtures) {
        console.warn(m);
      }
    } else {
      console.log("[dry-run] All fixture files present.");
    }

    console.log("[dry-run] Validation complete — no API calls made.");
    process.exit(0);
  }

  const fixturesDir = path.resolve(__dirname, "fixtures");

  console.log(
    `Running ${casesToRun.length} eval case(s) against ${ARB_BASE_URL} ...\n`
  );
  if (getClientPrincipalHeader()) {
    console.log(`Using authenticated eval principal: ${ARB_EVAL_USER_ID}\n`);
  }

  const results: CaseResult[] = [];

  for (const evalCase of casesToRun) {
    process.stdout.write(`  [running] ${evalCase.id} — ${evalCase.description.slice(0, 60)}...`);
    const result = await runCase(evalCase, fixturesDir);
    process.stdout.write(result.passed ? " PASS\n" : " FAIL\n");
    results.push(result);
  }

  renderReport(results);

  const anyFailed = results.some((r) => !r.passed);
  process.exit(anyFailed ? 1 : 0);
}

main().catch((err) => {
  console.error("[fatal]", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
