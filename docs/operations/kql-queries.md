# KQL Query Catalog — Azure Review Assistant Application Insights

**Version:** 1.0
**Date:** 2026-05-04
**Workspace:** `arb-appinsights` (Application Insights)
**Audience:** Rackspace platform engineers, on-call engineers

---

## How to run these queries

**Azure portal:**
1. Navigate to your Application Insights resource (`arb-appinsights`).
2. Select **Logs** in the left menu.
3. Paste any query below into the query editor.
4. Adjust the time range picker or use the `ago()` expressions already in each query.
5. Click **Run**.

**Azure CLI:**
```bash
az monitor app-insights query \
  --app arb-appinsights \
  --analytics-query "<paste query here>" \
  --offset 7d
```

**Saved queries:** Each query below should be saved under **Logs > Queries > My queries** with the title listed so on-call engineers can run them quickly during incidents.

---

## Query 1 — Failed Document Extractions (Last 24 Hours)

**Purpose:** Identify documents that failed to extract, along with error detail, to triage Incident 1 (extraction failures) and track extraction reliability.

```kql
customEvents
| where timestamp > ago(24h)
| where name == "extraction_failed"
| extend
    documentId   = tostring(customDimensions["documentId"]),
    userId       = tostring(customDimensions["userId"]),
    errorCode    = tostring(customDimensions["errorCode"]),
    errorMessage = tostring(customDimensions["errorMessage"]),
    fileType     = tostring(customDimensions["fileType"]),
    fileSizeMb   = todouble(customDimensions["fileSizeMb"])
| project timestamp, documentId, userId, errorCode, errorMessage, fileType, fileSizeMb
| order by timestamp desc
```

**Interpreting results:**

- Each row is one failed extraction attempt.
- `errorCode` values: `DOC_INTEL_TIMEOUT`, `UNSUPPORTED_FORMAT`, `SIZE_EXCEEDED`, `QUOTA_EXHAUSTED`, `SERVICE_UNAVAILABLE`.
- A cluster of `SERVICE_UNAVAILABLE` errors within a short window indicates an Azure Document Intelligence outage — check Azure status.
- `QUOTA_EXHAUSTED` appearing more than once in a day means usage has hit the subscription limit — escalate to REC-07 remediation.
- Zero rows means no extraction failures in the past 24 hours — this is the expected healthy state.

---

## Query 2 — Average Review Completion Time (Upload to Scorecard Generated)

**Purpose:** Measure end-to-end latency of the review pipeline from the moment a document is uploaded until the scorecard is available. Used for performance SLO tracking and detecting slowdowns.

```kql
let uploads = customEvents
    | where timestamp > ago(7d)
    | where name == "document_uploaded"
    | extend documentId = tostring(customDimensions["documentId"])
    | project uploadTime = timestamp, documentId;
let scorecards = customEvents
    | where timestamp > ago(7d)
    | where name == "scorecard_generated"
    | extend documentId = tostring(customDimensions["documentId"])
    | project scorecardTime = timestamp, documentId;
uploads
| join kind=inner scorecards on documentId
| extend completionSeconds = datetime_diff("second", scorecardTime, uploadTime)
| where completionSeconds > 0 and completionSeconds < 3600  // exclude outliers > 1 hour
| summarize
    p50  = percentile(completionSeconds, 50),
    p95  = percentile(completionSeconds, 95),
    p99  = percentile(completionSeconds, 99),
    avg  = avg(completionSeconds),
    minT = min(completionSeconds),
    maxT = max(completionSeconds),
    totalReviews = count()
```

**Interpreting results:**

- `p50` (median) is the typical user experience. Target: < 30 seconds.
- `p95` reflects the worst-case experience for 95% of users. Target: < 60 seconds.
- `p99` > 120 seconds indicates an outlier problem (very large documents or throttling) that warrants investigation.
- A sudden increase in `avg` compared to the previous week suggests a regression — correlate with recent deployments.
- `totalReviews` provides the sample size context for interpreting the percentiles.

---

## Query 3 — Export Format Distribution (Last 7 Days)

**Purpose:** Understand which export formats (CSV, HTML, Markdown) users prefer, to prioritize format improvements and detect unexpected format usage spikes.

```kql
customEvents
| where timestamp > ago(7d)
| where name == "review_exported"
| extend exportFormat = tostring(customDimensions["exportFormat"])
| summarize
    exportCount = count()
    by exportFormat
| extend
    percentage = round(todouble(exportCount) / todouble(toscalar(
        customEvents
        | where timestamp > ago(7d)
        | where name == "review_exported"
        | count
    )) * 100, 1)
| order by exportCount desc
```

**Interpreting results:**

- Each row represents one export format with its count and percentage of total exports.
- Expected formats: `csv`, `html`, `md`. Any unexpected value (e.g., `pdf`) indicates a client-side bug sending an unsupported format code.
- A shift in distribution (e.g., HTML suddenly dropping to 0%) may indicate a broken export endpoint — cross-check with Query 4 for related errors.
- Use this data to justify prioritizing format features in the product roadmap.

---

## Query 4 — Top 10 Error Types by Frequency (Last 7 Days)

**Purpose:** Surface the most common errors across the entire system to focus debugging efforts. Used during weekly monitoring and incident triage.

```kql
exceptions
| where timestamp > ago(7d)
| extend
    errorType    = tostring(customDimensions["errorType"]),
    functionName = tostring(customDimensions["functionName"]),
    outerMessage = outerMessage
| summarize
    occurrences     = count(),
    affectedUsers   = dcount(user_Id),
    lastSeen        = max(timestamp),
    firstSeen       = min(timestamp)
    by errorType, outerMessage, functionName
| top 10 by occurrences desc
| project errorType, outerMessage, functionName, occurrences, affectedUsers, firstSeen, lastSeen
```

**Interpreting results:**

- `occurrences` is the total count of that error in 7 days. High counts on a single error type indicate a systemic issue.
- `affectedUsers` distinguishes between a single user hitting a bug repeatedly versus a widespread regression.
- `functionName` identifies which Azure Function is the source — useful for routing to the right engineer.
- Compare against the previous week's results. New entries in the top 10 that did not appear before may indicate a regression introduced by a recent deployment.
- `StorageBlobError` or `KeyVaultError` in the top 10 are always high priority — escalate immediately.

---

## Query 5 — Unauthenticated vs Authenticated Session Ratio

**Purpose:** Detect whether the authentication gate is working correctly. A non-zero unauthenticated session count against protected routes indicates a potential auth bypass or misconfiguration.

```kql
requests
| where timestamp > ago(7d)
| where url contains "/api/"
| extend isAuthenticated = isnotempty(tostring(customDimensions["userId"]))
| summarize
    sessionCount = count()
    by isAuthenticated
| extend
    label      = iff(isAuthenticated, "Authenticated", "Unauthenticated"),
    percentage = round(todouble(sessionCount) / todouble(toscalar(
        requests
        | where timestamp > ago(7d)
        | where url contains "/api/"
        | count
    )) * 100, 1)
| project label, sessionCount, percentage
```

**Interpreting results:**

- In a correctly configured system, `Unauthenticated` count should be **zero** for all `/api/` routes.
- Any non-zero unauthenticated `/api/` requests should be investigated immediately as a potential auth bypass (correlate with specific URLs using the drill-down query below).
- The `/api/health` endpoint is exempt from auth — if it appears as unauthenticated traffic, that is expected. Filter it out with `| where url !contains "/api/health"` if needed.

**Drill-down to see unauthenticated URLs:**
```kql
requests
| where timestamp > ago(7d)
| where url contains "/api/"
| where isempty(tostring(customDimensions["userId"]))
| summarize count() by url
| order by count_ desc
```

---

## Query 6 — `arb_review_started` Events by Hour (Last 7 Days)

**Purpose:** Visualize when ARB reviews are initiated throughout the day and week. Identifies peak usage hours for capacity planning and distinguishes normal from abnormal usage patterns.

```kql
customEvents
| where timestamp > ago(7d)
| where name == "arb_review_started"
| extend
    hourOfDay  = hourofday(timestamp),
    dayOfWeek  = dayofweek(timestamp)
| summarize
    reviewCount = count()
    by bin(timestamp, 1h), hourOfDay, dayOfWeek
| project timestamp, hourOfDay, dayOfWeek, reviewCount
| order by timestamp asc
```

**Render as a time chart in the portal:**
```kql
customEvents
| where timestamp > ago(7d)
| where name == "arb_review_started"
| summarize reviewCount = count() by bin(timestamp, 1h)
| render timechart with (title="ARB Reviews Started per Hour")
```

**Interpreting results:**

- Expected pattern: peaks during Rackspace working hours (08:00–18:00 UTC), low activity on weekends.
- An unexpected spike outside business hours may indicate automated or scripted abuse — cross-check Query 5 for auth status.
- A sudden drop to zero during business hours is an early signal of a site-wide outage — correlate with Query 3 (no exports) and the health check.
- Use the hourly breakdown for capacity planning to ensure sufficient Function App pre-warmed instances during peak hours.

---

## Query 7 — `arb_finding_overridden` Rate (AI Finding Override Frequency)

**Purpose:** Measure how often reviewers disagree with and manually override AI-generated findings. A high override rate indicates the AI model may need retraining or threshold adjustment.

```kql
let totalFindings = toscalar(
    customEvents
    | where timestamp > ago(7d)
    | where name == "arb_finding_presented"
    | count
);
customEvents
| where timestamp > ago(7d)
| where name == "arb_finding_overridden"
| extend
    findingCategory = tostring(customDimensions["findingCategory"]),
    originalSeverity = tostring(customDimensions["originalSeverity"]),
    overriddenSeverity = tostring(customDimensions["overriddenSeverity"]),
    userId = tostring(customDimensions["userId"])
| summarize
    overrideCount      = count(),
    uniqueUsers        = dcount(userId),
    byCategory         = make_bag(pack(findingCategory, count()))
    by findingCategory
| extend overrideRate = round(todouble(overrideCount) / todouble(totalFindings) * 100, 2)
| order by overrideCount desc
```

**Overall override rate:**
```kql
let total = toscalar(customEvents | where timestamp > ago(7d) | where name == "arb_finding_presented" | count);
let overridden = toscalar(customEvents | where timestamp > ago(7d) | where name == "arb_finding_overridden" | count);
print overallOverrideRatePct = round(todouble(overridden) / todouble(total) * 100, 2),
      totalFindings = total,
      totalOverrides = overridden
```

**Interpreting results:**

- An overall override rate below **10%** suggests the AI findings are well-calibrated.
- A rate above **25%** for a specific `findingCategory` is a signal that the extraction or scoring logic for that category needs review.
- `originalSeverity` vs `overriddenSeverity` shows whether users are escalating (override to higher severity) or downgrading (dismissing false positives) — escalations are more concerning.
- Bring high-override categories to the next model review session with the ARB team.

---

## Query 8 — p50/p95/p99 Latency for `/api/analyze` Calls

**Purpose:** Track the API latency distribution for the document analysis endpoint, which is the most performance-sensitive path. Used for SLO compliance reporting.

```kql
requests
| where timestamp > ago(7d)
| where name == "POST /api/analyze" or url endswith "/api/analyze"
| where success == true
| summarize
    p50  = percentile(duration, 50),
    p95  = percentile(duration, 95),
    p99  = percentile(duration, 99),
    avgMs = avg(duration),
    minMs = min(duration),
    maxMs = max(duration),
    requestCount = count()
| extend
    p50_sec  = round(p50  / 1000, 2),
    p95_sec  = round(p95  / 1000, 2),
    p99_sec  = round(p99  / 1000, 2),
    avg_sec  = round(avgMs / 1000, 2)
| project p50_sec, p95_sec, p99_sec, avg_sec, minMs, maxMs, requestCount
```

**Trend over time (daily buckets):**
```kql
requests
| where timestamp > ago(7d)
| where name == "POST /api/analyze" or url endswith "/api/analyze"
| where success == true
| summarize
    p50 = percentile(duration, 50),
    p95 = percentile(duration, 95)
    by bin(timestamp, 1d)
| render timechart with (title="/api/analyze p50 and p95 latency (ms) — 7 days")
```

**Interpreting results:**

- Duration values are in milliseconds. The `_sec` columns convert to seconds for readability.
- **SLO targets:** p50 < 15,000 ms (15s), p95 < 45,000 ms (45s).
- p99 > 120,000 ms (2 minutes) suggests that some requests are hitting Function timeout limits — check for large documents or Document Intelligence throttling.
- A sudden jump in p95 on a specific day correlates with a deployment — check the GitHub Actions deploy log for that date.
- Always filter to `success == true` to avoid skewing latency with fast-failing error responses.

---

## Query 9 — Daily Active Users (Last 30 Days)

**Purpose:** Track user engagement over the past month. Identifies adoption trends, detects sudden drops that may indicate outages or usability regressions, and provides data for capacity planning.

```kql
customEvents
| where timestamp > ago(30d)
| where name in ("arb_review_started", "document_uploaded", "review_exported", "scorecard_viewed")
| extend userId = tostring(customDimensions["userId"])
| where isnotempty(userId)
| summarize
    dailyActiveUsers = dcount(userId)
    by bin(timestamp, 1d)
| order by timestamp asc
| render timechart with (title="Daily Active Users — Last 30 Days")
```

**Weekly aggregation for trend analysis:**
```kql
customEvents
| where timestamp > ago(30d)
| where name in ("arb_review_started", "document_uploaded", "review_exported", "scorecard_viewed")
| extend userId = tostring(customDimensions["userId"])
| where isnotempty(userId)
| summarize
    weeklyActiveUsers = dcount(userId),
    totalActions      = count()
    by bin(timestamp, 7d)
| order by timestamp asc
```

**Interpreting results:**

- `dailyActiveUsers` counts distinct Entra ID user IDs that performed at least one meaningful action each day.
- A day with zero DAU is almost certainly an outage — correlate with health check logs and deployment history.
- A gradual downward trend over 2+ weeks may indicate usability issues — schedule a user feedback session with ARB team leads.
- Expected pattern: 5–20 DAU on weekdays, near-zero on weekends.
- Sudden spikes (e.g., 50+ DAU) may indicate a coordinated review cycle — ensure infrastructure can handle the load.

---

## Query 10 — Failed Auth Attempts (Sign-In Initiated but Not Completed)

**Purpose:** Detect authentication failures — users who started the Entra ID sign-in flow but never successfully completed it. A high failure rate indicates an auth configuration problem (Incident 4) or a credential/access issue affecting a group of users.

```kql
let signInStarted = customEvents
    | where timestamp > ago(7d)
    | where name == "auth_signin_initiated"
    | extend sessionId = tostring(customDimensions["sessionId"]),
             userId    = tostring(customDimensions["userId"])
    | project startTime = timestamp, sessionId, userId;
let signInCompleted = customEvents
    | where timestamp > ago(7d)
    | where name == "auth_signin_completed"
    | extend sessionId = tostring(customDimensions["sessionId"])
    | project completedTime = timestamp, sessionId;
signInStarted
| join kind=leftanti signInCompleted on sessionId
| summarize
    failedAttempts = count(),
    uniqueUsers    = dcount(userId),
    firstFailure   = min(startTime),
    lastFailure    = max(startTime)
```

**Breakdown by user (to identify blocked individuals):**
```kql
let signInStarted = customEvents
    | where timestamp > ago(7d)
    | where name == "auth_signin_initiated"
    | extend sessionId = tostring(customDimensions["sessionId"]),
             userId    = tostring(customDimensions["userId"])
    | project startTime = timestamp, sessionId, userId;
let signInCompleted = customEvents
    | where timestamp > ago(7d)
    | where name == "auth_signin_completed"
    | extend sessionId = tostring(customDimensions["sessionId"])
    | project completedTime = timestamp, sessionId;
signInStarted
| join kind=leftanti signInCompleted on sessionId
| summarize
    failedCount = count(),
    lastAttempt = max(startTime)
    by userId
| order by failedCount desc
| take 20
```

**Interpreting results:**

- The top query gives a headline count. Target: **0 failed auth attempts** in any given 7-day window.
- Up to 3–5 failures may represent legitimate edge cases (browser closed mid-login, tab timeout). Above 10 is worth investigating.
- The per-user breakdown reveals whether one user is repeatedly failing (possible account lockout or license issue) versus many users failing once (systemic auth regression).
- If `uniqueUsers` > 5 with failures clustered in the same hour, treat as Incident 4 and begin the auth loop runbook immediately.
- Cross-reference failure timestamps with recent deployments to `staticwebapp.config.json` or changes to the Entra ID app registration.

---

## Appendix — Custom Event Reference

The following custom events are emitted by the Azure Functions layer and are referenced in the queries above.

| Event name | Emitted when | Key `customDimensions` |
|---|---|---|
| `document_uploaded` | A file is accepted and stored in blob | `documentId`, `userId`, `fileType`, `fileSizeMb` |
| `extraction_failed` | Document Intelligence returns an error | `documentId`, `userId`, `errorCode`, `errorMessage` |
| `arb_review_started` | The review assembly pipeline begins | `documentId`, `userId`, `reviewId` |
| `scorecard_generated` | The final scored review is written to blob | `documentId`, `reviewId`, `userId`, `totalScore` |
| `arb_finding_presented` | A single AI finding is returned to the client | `reviewId`, `findingCategory`, `severity` |
| `arb_finding_overridden` | A reviewer changes an AI finding | `reviewId`, `findingCategory`, `originalSeverity`, `overriddenSeverity`, `userId` |
| `review_exported` | A review is downloaded in a specific format | `reviewId`, `exportFormat`, `userId` |
| `scorecard_viewed` | The scorecard page is loaded | `reviewId`, `userId` |
| `auth_signin_initiated` | User is redirected to Entra ID login | `sessionId`, `userId` (if known) |
| `auth_signin_completed` | Entra ID callback is processed successfully | `sessionId`, `userId` |
