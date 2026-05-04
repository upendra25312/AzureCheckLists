# STRIDE Threat Model — Azure Review Assistant

**Document version:** 1.0
**Date:** 2026-05-04
**Author:** Security Architecture Review
**Classification:** Internal / Restricted

---

## 1. Architecture Summary

Azure Review Assistant is an internal Rackspace tool that automates Architecture Review Board (ARB) document analysis. The following components form the attack surface considered in this model.

| Component | Technology | Hosting |
|---|---|---|
| Frontend | Next.js static site | Azure Static Web Apps (SWA) |
| API layer | Azure Functions (Node.js) | Integrated with SWA |
| Document extraction | Azure Document Intelligence | Managed PaaS (multi-tenant) |
| Image analysis | Azure Computer Vision | Managed PaaS (multi-tenant) |
| Review storage | Azure Blob Storage | Private container, 7-day TTL lifecycle policy |
| Authentication | Entra ID (formerly Azure AD) | SWA built-in auth provider |

### Data flow summary

```
Browser (Entra ID session)
  --> POST /api/analyze (multipart, ≤20 MB)
        --> Azure Functions validates token + uploads blob
        --> Document Intelligence extracts text/tables
        --> Computer Vision processes embedded images
        --> Functions assembles review JSON → writes to Blob
  --> GET /api/review/{id}  (read result)
  --> GET /api/export/{id}?format=csv|html|md
```

### Trust boundaries

1. **Public internet → SWA edge** — TLS termination, Entra ID auth gate
2. **SWA edge → Azure Functions** — internal Azure network
3. **Azure Functions → PaaS APIs** — Azure backbone (private endpoints optional)
4. **Azure Functions → Blob Storage** — Azure backbone, SAS token or managed identity

---

## 2. Attack Surfaces and STRIDE Analysis

### 2.1 Document Upload Endpoint (`POST /api/analyze`)

This is the highest-risk surface because it accepts user-supplied binary content and drives downstream API calls.

#### S — Spoofing

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| S-1 | Attacker forges an Entra ID token to call `/api/analyze` as another user | **High** | SWA validates the `x-ms-client-principal` header; Functions re-validates the JWT signature against the Entra ID JWKS endpoint | Low — token forgery is computationally infeasible with valid JWKS pinning |
| S-2 | Attacker replays a captured valid bearer token | **Medium** | Entra ID issues short-lived access tokens (1-hour TTL) with audience/nonce binding | Low — window limited to token lifetime |

#### T — Tampering

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| T-1 | Attacker manipulates multipart body to inject a path-traversal filename | **High** | Functions strips the original filename; blob is addressed by a server-generated GUID | Low |
| T-2 | Malicious document exploits a parser vulnerability in Document Intelligence | **Critical** | Azure-managed service applies its own sandbox; Functions enforces 20 MB size cap and MIME allowlist (pdf, docx, pptx, png, jpg) | **Medium** — relies on Microsoft patch cadence; no in-house parser |
| T-3 | MIME-type spoofing (e.g., executable disguised as PDF) | **High** | Functions validates magic bytes, not just `Content-Type` header | Low |

#### R — Repudiation

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| R-1 | User denies uploading a document that triggered a policy violation | **Medium** | Each upload is logged to Application Insights with the Entra ID `oid` claim, timestamp, and blob GUID | Low |
| R-2 | Log tampering to remove upload evidence | **Medium** | Application Insights workspace has 90-day immutable retention; workspace is write-only from Functions | Low |

#### I — Information Disclosure

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| I-1 | Document content returned in error messages or stack traces | **High** | Functions returns generic error codes; verbose errors go to Application Insights only | Low |
| I-2 | Blob SAS URL exposed in client response | **High** | Signed URLs are never returned to the client; the Functions API acts as a proxy | Low |
| I-3 | Overly permissive CORS allows a rogue origin to POST documents | **High** | SWA CORS policy restricts origins to `*.rackspace.com` and `localhost` (dev only) | Low |

#### D — Denial of Service

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| D-1 | Large-document flood exhausting Function concurrency | **High** | 20 MB per-file cap; SWA applies rate limiting at the edge (Azure Front Door) | **Medium** — no per-user throttle on upload frequency |
| D-2 | Zip-bomb or deeply nested DOCX XML expanding on extraction | **Medium** | File size cap limits expansion window; Document Intelligence runs in its own sandbox | Medium |

#### E — Elevation of Privilege

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| E-1 | Server-side template injection through document content reaching the review template engine | **High** | Review assembly uses a typed JSON schema, not a string-interpolation template; no eval() paths | Low |
| E-2 | Function identity over-permissioned to write to non-review containers | **Medium** | Managed identity scoped to the single review blob container with `Storage Blob Data Contributor` | Low |

---

### 2.2 Authentication Flow (Entra ID via SWA)

#### S — Spoofing

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| S-3 | Open-redirect attack on the post-login `redirect_uri` | **High** | SWA built-in auth validates `redirect_uri` against an allowlist; custom redirects are rejected | Low |
| S-4 | Session fixation — attacker plants a session cookie before login | **Medium** | SWA issues a new session token post-authentication; pre-auth cookies are invalidated | Low |

#### T — Tampering

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| T-4 | Cookie tampering to escalate role from `reviewer` to `admin` | **Critical** | Role claims are embedded in the Entra ID token, not the cookie; token is verified server-side on every request | Low |

#### R — Repudiation

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| R-3 | User denies performing a role-sensitive action (e.g., approving a review) | **Medium** | Entra ID sign-in logs + Application Insights custom events capture `oid`, action, and timestamp | Low |

#### I — Information Disclosure

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| I-4 | `id_token` leaked in browser history via URL fragment | **Medium** | SWA auth uses authorization code flow (PKCE); tokens are exchanged server-side and never appear in URL | Low |
| I-5 | Auth cookies transmitted over plain HTTP | **High** | SWA enforces HTTPS-only with HSTS; `Secure` and `HttpOnly` flags set on all session cookies | Low |

#### D — Denial of Service

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| D-3 | Credential-stuffing attack locks out legitimate Rackspace accounts | **High** | Entra ID Smart Lockout activates after threshold failed attempts; MFA enforced for all accounts | Low |

#### E — Elevation of Privilege

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| E-3 | Compromised low-privilege Entra ID account used to access all reviews | **High** | Reviews are namespaced by the uploader's `oid`; cross-user access requires an explicit share or admin role | **Medium** — no row-level security in blob; naming convention is the only isolation |

---

### 2.3 Azure Document Intelligence API Call Chain

#### S — Spoofing

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| S-5 | DNS hijacking redirects Document Intelligence calls to a rogue endpoint | **High** | Endpoint URL is hardcoded in Function App settings; TLS certificate is verified against DigiCert CA | Low |

#### T — Tampering

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| T-5 | Man-in-the-middle modifies the JSON response to inject false findings | **High** | TLS with certificate pinning (via Azure SDK); response is schema-validated before use | Low |
| T-6 | Attacker modifies Function App settings to point to a rogue Document Intelligence endpoint | **High** | Function App settings protected by Azure RBAC; only `Owner`/`Contributor` roles can modify | Low |

#### R — Repudiation

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| R-4 | Dispute over what Document Intelligence actually returned for a given document | **Low** | Raw API response is stored alongside the processed review in Blob (7-day TTL) | Low |

#### I — Information Disclosure

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| I-6 | Document content sent to a shared Document Intelligence endpoint visible to other tenants | **High** | Azure Document Intelligence is provisioned in Rackspace's own subscription; data is logically isolated per resource | **Medium** — relies on Microsoft's tenant isolation guarantees |
| I-7 | API key for Document Intelligence stored in plaintext | **Critical** | Key stored in Azure Key Vault; accessed via managed identity reference in Function App settings | Low |

#### D — Denial of Service

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| D-4 | Document Intelligence quota exhaustion through repeated large submissions | **Medium** | Per-subscription quota enforced by Azure; Functions applies back-pressure with exponential retry + circuit breaker | **Medium** — no per-user quota tracking in Functions today |

#### E — Elevation of Privilege

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| E-4 | Compromised Document Intelligence API key used to submit arbitrary documents | **High** | Key stored in Key Vault; key rotation enforced on 90-day schedule | Low after rotation |

---

### 2.4 Review Storage (Azure Blob — 7-day TTL)

#### S — Spoofing

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| S-6 | Attacker guesses a review blob name to access another user's review | **High** | Blob names are UUIDs (v4); guessing probability is astronomically low | Low |

#### T — Tampering

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| T-7 | Attacker with stolen managed identity credential overwrites a review blob | **High** | Blob versioning enabled; previous versions retained for 7 days; immutable storage policy under evaluation | **Medium** — immutable storage not yet enabled |
| T-8 | Lifecycle policy misconfiguration causes premature deletion or indefinite retention | **Medium** | Lifecycle policy defined in IaC (Bicep); changes require PR approval | Low |

#### R — Repudiation

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| R-5 | Dispute over whether a review was ever stored | **Low** | Storage diagnostic logs enabled; write operations captured with timestamp and caller identity | Low |

#### I — Information Disclosure

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| I-8 | Storage account access key exposed, granting full read of all reviews | **Critical** | Shared access keys disabled on storage account; only managed identity and short-lived SAS tokens allowed | Low |
| I-9 | Blob container accidentally set to public access | **Critical** | Public access disabled at storage account level (enforced by Azure Policy); cannot be overridden per-container | Low |
| I-10 | Review data retained beyond its intended 7-day TTL | **Medium** | Lifecycle management rule configured; audit monthly via Azure Storage Explorer | Low |

#### D — Denial of Service

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| D-5 | Storage account throttled due to high transaction volume | **Low** | Premium Block Blob tier with high IOPS limit; Azure Monitor alerts on throttling metrics | Low |

#### E — Elevation of Privilege

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| E-5 | Function managed identity has write access to containers beyond the review container | **High** | RBAC assignment scoped to specific container, not storage account level | Low |

---

### 2.5 Export Endpoints (`GET /api/export/{id}`)

#### S — Spoofing

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| S-7 | Attacker calls export endpoint with another user's review ID | **High** | Export endpoint verifies the requesting user's `oid` matches the review owner stored in blob metadata | **Medium** — ownership check implemented but not covered by automated tests |

#### T — Tampering

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| T-9 | HTML export injects `<script>` tags via unsanitized review content | **High** | Review content is HTML-escaped before injection into the export template; CSP header blocks inline scripts | Low |
| T-10 | CSV export contains formula-injection payloads (`=CMD`, `@SUM`) | **Medium** | All cell values prefixed with a single quote if they begin with `=`, `+`, `-`, or `@` | Low |

#### R — Repudiation

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| R-6 | Dispute over what was exported from a review | **Low** | Export event logged with format, review ID, user `oid`, and timestamp | Low |

#### I — Information Disclosure

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| I-11 | Export endpoint served without authentication, making reviews downloadable by unauthenticated parties | **Critical** | All `/api/*` routes require a valid Entra ID session enforced at SWA routing level | Low |
| I-12 | Exported file cached by CDN edge and served to wrong user | **High** | Export responses set `Cache-Control: no-store, private`; CDN pass-through only | Low |

#### D — Denial of Service

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| D-6 | Export endpoint called in a tight loop to exhaust Function instances | **Medium** | SWA rate limiting + Azure Functions consumption plan auto-scaling; per-user rate limit not yet implemented | **Medium** |

#### E — Elevation of Privilege

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| E-6 | Path traversal in `{id}` parameter reaches blobs outside review container | **High** | ID validated as UUID v4 format with strict regex before any storage operation | Low |

---

### 2.6 Azure Functions API Surface (General)

#### S — Spoofing

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| S-8 | Attacker calls Functions host key endpoint to enumerate function URLs | **Medium** | Functions host key endpoint is disabled in production; master key stored in Key Vault | Low |

#### T — Tampering

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| T-11 | Dependency confusion attack injects a malicious npm package | **High** | `package-lock.json` committed; npm audit runs in CI; private feed for internal packages | **Medium** — no Sigstore/provenance verification on third-party packages |

#### R — Repudiation

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| R-7 | Attacker performs an action and claims the request logs are fabricated | **Low** | Application Insights is a write-once log store from the Functions perspective; workspace key held only by Microsoft | Low |

#### I — Information Disclosure

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| I-13 | Azure Functions runtime exception leaks internal stack trace to client | **High** | Global error handler catches all unhandled exceptions and returns a generic 500 response | Low |
| I-14 | Environment variables (Key Vault refs, connection strings) exposed via diagnostic endpoint | **High** | `/api/health` returns only version and status — no configuration values | Low |

#### D — Denial of Service

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| D-7 | Cold-start latency spike causes timeout cascade during peak usage | **Low** | Functions deployed on Premium plan for pre-warmed instances in production | Low |
| D-8 | Unbounded concurrency exhausts downstream PaaS quotas | **Medium** | `maxConcurrentRequests` set to 50 in `host.json`; queue-based decoupling for Document Intelligence calls | **Medium** — queue depth monitoring alert not yet configured |

#### E — Elevation of Privilege

| # | Threat | Risk | Current Mitigation | Residual Risk |
|---|---|---|---|---|
| E-7 | Function App compromised via outdated runtime version with known CVE | **High** | Azure Functions runtime auto-update enabled; runtime version pinned to LTS; dependabot scanning active | Low |

---

## 3. Consolidated Threat Summary Table

| ID | Attack Surface | STRIDE Category | Risk | Mitigation Status |
|---|---|---|---|---|
| T-2 | Document upload | Tampering | Critical | Partially mitigated (Microsoft-managed) |
| T-4 | Auth flow | Tampering | Critical | Mitigated |
| I-7 | Document Intelligence API | Info Disclosure | Critical | Mitigated (Key Vault) |
| I-8 | Blob storage | Info Disclosure | Critical | Mitigated |
| I-9 | Blob storage | Info Disclosure | Critical | Mitigated |
| I-11 | Export endpoints | Info Disclosure | Critical | Mitigated |
| S-1 | Document upload | Spoofing | High | Mitigated |
| T-1 | Document upload | Tampering | High | Mitigated |
| T-3 | Document upload | Tampering | High | Mitigated |
| I-1 | Document upload | Info Disclosure | High | Mitigated |
| I-2 | Document upload | Info Disclosure | High | Mitigated |
| I-3 | Document upload | Info Disclosure | High | Mitigated |
| D-1 | Document upload | DoS | High | **Residual: no per-user upload rate limit** |
| E-1 | Document upload | Elevation | High | Mitigated |
| S-3 | Auth flow | Spoofing | High | Mitigated |
| T-5 | Document Intelligence | Tampering | High | Mitigated |
| I-5 | Auth flow | Info Disclosure | High | Mitigated |
| D-3 | Auth flow | DoS | High | Mitigated |
| E-3 | Auth flow | Elevation | High | **Residual: no blob-level row security** |
| I-6 | Document Intelligence | Info Disclosure | High | **Residual: Microsoft isolation boundary** |
| E-4 | Document Intelligence | Elevation | High | Mitigated (Key Vault + rotation) |
| T-7 | Blob storage | Tampering | High | **Residual: immutable storage not enabled** |
| S-7 | Export endpoints | Spoofing | High | **Residual: ownership check not test-covered** |
| T-9 | Export endpoints | Tampering | High | Mitigated |
| I-12 | Export endpoints | Info Disclosure | High | Mitigated |
| E-6 | Export endpoints | Elevation | High | Mitigated |
| S-8 | Functions general | Spoofing | Medium | Mitigated |
| T-11 | Functions general | Tampering | High | **Residual: no provenance verification** |
| I-13 | Functions general | Info Disclosure | High | Mitigated |
| I-14 | Functions general | Info Disclosure | High | Mitigated |
| D-2 | Document upload | DoS | Medium | Medium residual |
| D-4 | Document Intelligence | DoS | Medium | **Residual: no per-user quota** |
| D-6 | Export endpoints | DoS | Medium | **Residual: no per-user rate limit** |
| D-8 | Functions general | DoS | Medium | **Residual: queue depth alert missing** |
| T-8 | Blob storage | Tampering | Medium | Mitigated (IaC-controlled) |
| S-2 | Document upload | Spoofing | Medium | Mitigated |
| S-4 | Auth flow | Spoofing | Medium | Mitigated |
| I-4 | Auth flow | Info Disclosure | Medium | Mitigated |
| R-1–R-7 | All surfaces | Repudiation | Low–Medium | Mitigated (App Insights + immutable logs) |

---

## 4. Recommendations for Residual Risks

The following items have residual risk above the acceptable Low threshold and require owner assignment and remediation timeline.

### REC-01 — Implement per-user upload rate limiting (addresses D-1, D-6)

**Priority:** High
**Owner:** API team
**Action:** Add a sliding-window rate limiter in the Functions middleware layer using Azure Cache for Redis. Limit each Entra ID `oid` to 20 uploads per 10-minute window and 5 exports per minute.
**Target date:** Q2 2026

### REC-02 — Enable Azure Blob immutable storage policy (addresses T-7)

**Priority:** High
**Owner:** Platform / Infrastructure
**Action:** Enable time-based immutability policy on the reviews container with a lock period of 7 days, matching the existing TTL. This prevents overwrite or deletion until the lock expires.
**Target date:** Q2 2026

### REC-03 — Add automated tests for export ownership validation (addresses S-7)

**Priority:** High
**Owner:** QA / API team
**Action:** Add integration tests that assert a 403 response when user A requests an export of user B's review ID. Include in the GitHub Actions CI pipeline.
**Target date:** Q2 2026

### REC-04 — Enable npm package provenance verification (addresses T-11)

**Priority:** Medium
**Owner:** DevSecOps
**Action:** Enable `npm audit signatures` in CI and require provenance attestations for all direct dependencies using npm's `--audit-level=high` flag. Evaluate Sigstore integration.
**Target date:** Q3 2026

### REC-05 — Configure queue depth monitoring alerts (addresses D-8)

**Priority:** Medium
**Owner:** Operations
**Action:** Add an Azure Monitor alert rule that fires when the Document Intelligence work queue depth exceeds 50 messages for more than 5 minutes. Route to the on-call Slack channel.
**Target date:** Q2 2026

### REC-06 — Evaluate Microsoft Customer Lockbox for Document Intelligence (addresses I-6)

**Priority:** Medium
**Owner:** Security / Architecture
**Action:** Assess whether Customer Lockbox for Azure AI services can be enabled on the subscription to provide explicit approval control over any Microsoft support access to submitted documents.
**Target date:** Q3 2026

### REC-07 — Implement per-user Document Intelligence quota tracking (addresses D-4)

**Priority:** Medium
**Owner:** API team
**Action:** Track per-user extraction call counts in Azure Cache for Redis. Return HTTP 429 with `Retry-After` header when a user exceeds 50 extractions per hour.
**Target date:** Q3 2026

### REC-08 — Evaluate blob-level RBAC to replace naming-convention isolation (addresses E-3)

**Priority:** Medium
**Owner:** Architecture / Platform
**Action:** Assess Azure Data Lake Storage Gen2 ACLs or a Cosmos DB index as an authorization layer for review ownership, eliminating reliance on UUID-based naming as the sole access control.
**Target date:** Q4 2026

---

*This document should be reviewed whenever a significant architectural change is made, at minimum every 6 months.*
