# Operational Runbook — Azure Review Assistant

**Version:** 1.0
**Date:** 2026-05-04
**Audience:** Rackspace platform engineers, on-call engineers
**Classification:** Internal

---

## 1. System Overview

### Purpose

Azure Review Assistant automates Architecture Review Board (ARB) document analysis for Rackspace. Architects upload design documents; the system extracts findings and generates a scored review scorecard.

### Component Map

| Component | Resource name | Technology | Purpose |
|---|---|---|---|
| Frontend + API gateway | `jolly-sea-014792b10.6.azurestaticapps.net` | Azure Static Web Apps | Hosts Next.js static site + routes `/api/*` to Functions |
| API layer | Integrated with SWA | Azure Functions (Node.js) | Business logic, orchestration |
| Document extraction | `arb-doc-intel` (Rackspace subscription) | Azure Document Intelligence | Text, table, and form extraction from uploaded files |
| Image analysis | `arb-vision` (Rackspace subscription) | Azure Computer Vision | Extracts text from embedded images and diagrams |
| File storage | `arbreviews` storage account | Azure Blob Storage | Stores uploads + review results; 7-day TTL lifecycle policy |
| Identity | Rackspace Entra ID tenant | Entra ID | Authentication for all users; SWA built-in auth provider |
| Observability | `arb-appinsights` | Application Insights | Request traces, custom events, exceptions |

### Key URLs

| URL | Purpose |
|---|---|
| `https://jolly-sea-014792b10.6.azurestaticapps.net` | Production site |
| `https://jolly-sea-014792b10.6.azurestaticapps.net/api/health` | Health check endpoint |
| `https://portal.azure.com` | Azure portal for resource management |
| `https://github.com/rackspace/arb-review-assistant` | Source repository |

### Dependencies

- Azure Static Web Apps (SWA) availability
- Azure Functions runtime (Node.js 20 LTS)
- Azure Document Intelligence (West Europe region)
- Azure Computer Vision (West Europe region)
- Azure Blob Storage (LRS, West Europe)
- Entra ID / Microsoft identity platform
- GitHub Actions for CI/CD

---

## 2. Health Check Procedure

Run this check at the start of any incident investigation and as part of the weekly monitoring checklist.

### 2.1 Automated health endpoint

```bash
curl -s https://jolly-sea-014792b10.6.azurestaticapps.net/api/health | jq .
```

**Expected response (HTTP 200):**

```json
{
  "status": "healthy",
  "version": "2.x.x",
  "timestamp": "2026-05-04T12:00:00.000Z",
  "dependencies": {
    "blobStorage": "ok",
    "documentIntelligence": "ok",
    "computerVision": "ok"
  },
  "uptime": 86400
}
```

**Field interpretation:**

| Field | Healthy value | Action if unhealthy |
|---|---|---|
| `status` | `"healthy"` | Escalate to on-call immediately if `"degraded"` or `"unhealthy"` |
| `dependencies.blobStorage` | `"ok"` | See Incident 5 (storage failure) |
| `dependencies.documentIntelligence` | `"ok"` | See Incident 1 (extraction failure) |
| `dependencies.computerVision` | `"ok"` | Treat same as Incident 1; CV failures degrade but do not block reviews |
| `uptime` | Any positive integer (seconds) | Low uptime indicates a recent restart |

### 2.2 Manual spot checks

```bash
# Check SWA is serving the frontend
curl -o /dev/null -s -w "%{http_code}" https://jolly-sea-014792b10.6.azurestaticapps.net/

# Check auth redirect (expect 302 to Entra ID login)
curl -o /dev/null -s -w "%{http_code}" https://jolly-sea-014792b10.6.azurestaticapps.net/api/analyze

# Check Application Insights live metrics (requires Azure CLI)
az monitor app-insights query \
  --app arb-appinsights \
  --analytics-query "requests | where timestamp > ago(5m) | summarize count() by resultCode" \
  --offset 5M
```

---

## 3. Deployment Procedure

Deployments are fully automated via GitHub Actions on every push to `main`. No manual steps are required for standard releases.

### 3.1 Standard deployment

1. Merge the feature branch into `main` via a pull request on GitHub.
2. The GitHub Actions workflow `deploy.yml` triggers automatically.
3. The workflow runs:
   - `npm ci` and `npm run build` (Next.js static export)
   - `npm test` (unit + integration tests)
   - Azure SWA CLI deployment to the production SWA resource
4. Typical end-to-end time: **2 minutes** from push to live.
5. Monitor the deployment in the GitHub Actions tab of the repository.

### 3.2 Verifying a deployment

After the GitHub Actions workflow shows green:

```bash
# Confirm the version number updated
curl -s https://jolly-sea-014792b10.6.azurestaticapps.net/api/health | jq .version

# Confirm the expected git SHA is deployed (check build logs for injected NEXT_PUBLIC_BUILD_SHA)
```

### 3.3 Deployment via Azure portal (emergency only)

If GitHub Actions is unavailable:

1. Navigate to the SWA resource in the Azure portal.
2. Go to **Deployment** > **Manual deploy**.
3. Upload the pre-built `out/` directory.
4. This bypasses the CI pipeline — use only when CI is confirmed broken, and create a follow-up issue.

---

## 4. Rollback Procedure

### 4.1 Rollback via git revert (preferred)

```bash
# Identify the last known good commit SHA
git log --oneline -10

# Revert the bad commit
git revert <bad-commit-sha> --no-edit

# Push to main — this triggers a new deployment automatically
git push origin main
```

The revert commit will appear in the deployment history and preserves a clean audit trail.

### 4.2 Rollback via re-running a previous workflow

If the broken commit introduced a regression that is easy to isolate:

```bash
# List recent workflow runs
gh run list --workflow=deploy.yml --limit 10

# Re-run a specific successful run
gh run rerun <run-id>
```

Note: Re-running a previous workflow redeploys the artifact from that run. Verify the `version` field in the health check endpoint matches the expected older version.

### 4.3 Rollback via Azure SWA portal

1. Navigate to the SWA resource in the Azure portal.
2. Go to **Deployment history**.
3. Select the last known good deployment and click **Reactivate**.

---

## 5. Incident Response Playbook

### Incident 1 — Document Extraction Returns Empty or Fails

**Symptoms:**
- Users report that uploaded documents return a blank review or a generic error message.
- Application Insights shows `extraction_failed` custom events or HTTP 500 from `/api/analyze`.

**Diagnosis steps:**

```bash
# Check Document Intelligence availability
az cognitiveservices account show \
  --name arb-doc-intel \
  --resource-group arb-rg \
  --query "properties.provisioningState"

# Check for quota exhaustion
az monitor metrics list \
  --resource /subscriptions/<sub-id>/resourceGroups/arb-rg/providers/Microsoft.CognitiveServices/accounts/arb-doc-intel \
  --metric "TotalCalls,SuccessfulCalls,ClientErrors,ServerErrors" \
  --interval PT5M

# Check Azure status for Document Intelligence
# Navigate to: https://azure.status.microsoft.com/
```

**Resolution:**

| Cause | Resolution |
|---|---|
| Document Intelligence service outage | Wait for Azure recovery; enable maintenance page on SWA; communicate ETA to users |
| API key expired or revoked | Rotate key (see Section 7); update Key Vault secret; Functions will pick up new value within 5 minutes |
| Quota exhausted for the month | Request quota increase in Azure portal; or throttle incoming requests via the rate limiter |
| Unsupported document format slipped through | Check Application Insights for the rejected MIME type; update the allowlist in Function code and redeploy |
| Document Intelligence cold start timeout | Retry the upload; if persistent, check if the resource is in the correct region |

---

### Incident 2 — ARB Review Creation Fails

**Symptoms:**
- Extraction succeeds (document text appears in logs) but no scorecard is generated.
- Application Insights shows `arb_review_creation_failed` or unhandled exceptions in the review assembly function.

**Diagnosis steps:**

```bash
# Query Application Insights for recent exceptions
az monitor app-insights query \
  --app arb-appinsights \
  --analytics-query "exceptions | where timestamp > ago(1h) | order by timestamp desc | take 20"

# Check blob storage write errors
az monitor app-insights query \
  --app arb-appinsights \
  --analytics-query "traces | where message contains 'BlobStorageError' | where timestamp > ago(1h)"
```

**Resolution:**

| Cause | Resolution |
|---|---|
| Schema validation error on extracted content | Check the exception details for which field failed; patch the schema guard in Functions and redeploy |
| Blob storage write failure | See Incident 5 (storage connection fails) |
| Scoring rule misconfiguration | Roll back the last deployment (Section 4); investigate scoring rule change in the PR diff |
| Memory exhaustion on large documents | Check Function App memory metrics; increase Function App plan size or add document page limit |

---

### Incident 3 — Site Returns 503

**Symptoms:**
- The production URL returns HTTP 503 for all pages, including the root.
- Users cannot access the site at all.

**Diagnosis steps:**

```bash
# Check SWA resource health in Azure portal
az staticwebapp show \
  --name jolly-sea-014792b10 \
  --resource-group arb-rg \
  --query "properties.provisioningState"

# Check for an active deployment in progress
gh run list --workflow=deploy.yml --limit 5

# Check Azure service health for Static Web Apps in West Europe
# https://azure.status.microsoft.com/
```

**Resolution:**

| Cause | Resolution |
|---|---|
| Deployment in progress | Wait 2–3 minutes for the deployment to complete |
| Failed deployment left site in broken state | Rollback via Azure SWA portal (Section 4.3) |
| Azure Static Web Apps regional outage | Enable a static fallback page hosted on Azure Storage with a custom domain; communicate via Slack |
| DNS misconfiguration | Check Azure DNS records; restore the CNAME from the SWA domain in the DNS zone |
| Custom domain TLS certificate expired | Renew the certificate in SWA > Custom Domains; SWA auto-renews managed certificates |

---

### Incident 4 — Auth Loop (Redirect Keeps Repeating)

**Symptoms:**
- Users are repeatedly redirected to the Entra ID login page without successfully authenticating.
- After logging in, the browser is sent back to the login page immediately.
- Users report seeing `AADSTS` error codes in the browser URL.

**Diagnosis steps:**

```bash
# Capture the full AADSTS error code from the redirect URL
# Common codes:
#   AADSTS50011 — redirect URI mismatch
#   AADSTS700016 — application not found in tenant
#   AADSTS90072 — user account type not permitted

# Check the SWA auth configuration
az staticwebapp show \
  --name jolly-sea-014792b10 \
  --resource-group arb-rg \
  --query "properties.customProperties"

# Verify the Entra ID app registration redirect URI includes the SWA auth callback
# Expected: https://jolly-sea-014792b10.6.azurestaticapps.net/.auth/login/aad/callback
```

**Resolution:**

| Cause | Resolution |
|---|---|
| Redirect URI mismatch (AADSTS50011) | Add the correct callback URI to the Entra ID app registration in Azure portal > App Registrations > Authentication |
| SWA auth config (`staticwebapp.config.json`) corrupted | Restore from the last known good version in git; redeploy |
| Session cookie blocked by browser policy | Instruct the user to clear cookies and try in a private window; check `SameSite` and `Secure` cookie flags |
| Entra ID conditional access policy blocking the user | Review the conditional access policy in Entra ID > Security > Conditional Access; confirm the user's device is compliant |
| Token lifetime policy mismatch | Align the Entra ID token lifetime with the SWA session expiry in the auth configuration |

---

### Incident 5 — Storage Connection Fails

**Symptoms:**
- Health check returns `"blobStorage": "error"`.
- Uploads succeed but reviews are never stored; users receive a 500 error after waiting.
- Application Insights traces show `StorageError` or `AccountNotFound`.

**Diagnosis steps:**

```bash
# Check storage account provisioning state
az storage account show \
  --name arbreviews \
  --resource-group arb-rg \
  --query "provisioningState"

# Test connectivity from the Functions App
# In Azure portal: Function App > Diagnose and solve problems > Storage diagnostics

# Check managed identity role assignments
az role assignment list \
  --assignee <function-app-managed-identity-object-id> \
  --scope /subscriptions/<sub-id>/resourceGroups/arb-rg/providers/Microsoft.Storage/storageAccounts/arbreviews
```

**Resolution:**

| Cause | Resolution |
|---|---|
| Managed identity missing RBAC role | Re-assign `Storage Blob Data Contributor` to the Function App managed identity on the storage account |
| Storage account network rules blocking Functions | Add the Function App's outbound IP ranges to the storage account firewall; or enable private endpoint |
| Storage account deleted or misconfigured | Restore from the IaC Bicep template; re-run the `infra` GitHub Actions workflow |
| Storage account throttled | Check transaction metrics; reduce concurrency in Functions `host.json`; request quota increase |
| Key Vault reference resolution failure | Verify the Key Vault access policy grants the Function App managed identity `Get` on secrets; check Key Vault firewall |

---

## 6. API Key Rotation

### 6.1 Document Intelligence key rotation

```bash
# 1. Generate a new key in Azure portal or via CLI
az cognitiveservices account keys regenerate \
  --name arb-doc-intel \
  --resource-group arb-rg \
  --key-name Key1

# 2. Retrieve the new key
NEW_KEY=$(az cognitiveservices account keys list \
  --name arb-doc-intel \
  --resource-group arb-rg \
  --query "key1" -o tsv)

# 3. Update the Key Vault secret
az keyvault secret set \
  --vault-name arb-keyvault \
  --name "document-intelligence-key" \
  --value "$NEW_KEY"

# 4. Azure Functions will pick up the updated Key Vault reference within ~5 minutes.
# 5. Verify the health check returns "documentIntelligence": "ok"
# 6. Revoke Key2 if it was previously in use (rotate Key2 next cycle)
```

### 6.2 Computer Vision key rotation

```bash
# Follow the same pattern as Document Intelligence, replacing resource name and secret name:
az cognitiveservices account keys regenerate \
  --name arb-vision \
  --resource-group arb-rg \
  --key-name Key1

NEW_KEY=$(az cognitiveservices account keys list \
  --name arb-vision \
  --resource-group arb-rg \
  --query "key1" -o tsv)

az keyvault secret set \
  --vault-name arb-keyvault \
  --name "computer-vision-key" \
  --value "$NEW_KEY"

# Verify: curl health endpoint and confirm "computerVision": "ok"
```

### 6.3 Storage Account — managed identity is preferred; no key needed

The production storage account has shared access keys **disabled** and uses the Function App managed identity exclusively. If a legacy SAS token was issued for testing:

```bash
# Revoke all SAS tokens by rotating the storage account key
az storage account keys renew \
  --account-name arbreviews \
  --resource-group arb-rg \
  --key primary

# Confirm shared keys remain disabled after rotation
az storage account show \
  --name arbreviews \
  --resource-group arb-rg \
  --query "allowSharedKeyAccess"
# Expected output: false
```

---

## 7. Monthly Cost Check Procedure

**Target:** Total Azure spend for all ARB Review Assistant resources should remain below **$60/month**.

### 7.1 Azure Cost Management review

1. Navigate to **Azure portal > Cost Management + Billing > Cost analysis**.
2. Set the scope to the `arb-rg` resource group.
3. Set the date range to the current calendar month.
4. Group by **Service name** to see per-component breakdown.

**Expected cost breakdown:**

| Service | Expected monthly cost |
|---|---|
| Azure Static Web Apps (Standard tier) | ~$9 |
| Azure Functions (consumption / premium) | ~$5–15 |
| Azure Document Intelligence (pay-per-page) | ~$10–20 depending on volume |
| Azure Computer Vision (pay-per-call) | ~$5–10 |
| Azure Blob Storage (LRS, < 10 GB + transactions) | ~$2–5 |
| Application Insights (per GB ingested) | ~$2–5 |
| Azure Key Vault (operations) | ~$1 |
| **Total estimated** | **$34–65** |

### 7.2 Alert if over budget

```bash
# Create or verify a budget alert is in place
az consumption budget show \
  --budget-name arb-monthly-budget \
  --resource-group arb-rg
# Expected: threshold 60, contactEmails include on-call address
```

If no budget alert exists, create one via **Azure portal > Cost Management > Budgets > Add**.

### 7.3 Cost spike diagnosis

If the monthly cost exceeds $60:

- Check Document Intelligence page counts — a single large document submission loop can spike costs.
- Check Computer Vision call volume — each image in a document generates a separate call.
- Check Application Insights ingestion — verbose logging can generate significant data volume; review sampling configuration.

---

## 8. Service Level Objectives (SLOs)

These are the committed performance targets for the pilot deployment. App Insights alerts (configured in §7.2) should fire when any SLO is breached.

| SLO | Target | Measurement | Alert threshold |
|---|---|---|---|
| **Document extraction p95 latency** | < 60 seconds | Time from upload submission to extraction complete event | > 90s for 5 consecutive requests |
| **Finding generation p95 latency** | < 10 minutes | Time from extraction complete to findings available | > 12 min for any single review |
| **API availability** | ≥ 99.5% / month | `/api/health` endpoint success rate | < 99% in any rolling 24h window |
| **Homepage load time** | < 3 seconds | CDN-served static assets (SWA edge) | Not alertable — monitor in weekly check |
| **Monthly cost** | < USD 60 | Azure Cost Management — resource group total | > USD 50 (warning), > USD 60 (critical) |
| **Search index size** | < 40 MB | Azure AI Search index size (Free tier cap: 50 MB) | > 40 MB triggers upgrade review |
| **Error rate** | < 1% of API requests | 5xx responses / total requests in App Insights | > 2% in any 1h window |

**SLO breach response:** See §5 (Incident Response) for escalation steps.

---

## 9. Weekly Monitoring Checklist

Perform the following checks every Monday before 10:00 AM local time.

| # | Check | How | Pass criterion |
|---|---|---|---|
| 1 | Health endpoint | `curl .../api/health` | HTTP 200, all dependencies `"ok"` |
| 2 | Failed extractions last 7 days | KQL query #1 in `kql-queries.md` | < 5 failures; zero spikes |
| 3 | Average review completion time | KQL query #2 in `kql-queries.md` | p95 < 60 seconds |
| 4 | Top errors | KQL query #4 in `kql-queries.md` | No new error type appearing in top 5 |
| 5 | Auth failures | KQL query #10 in `kql-queries.md` | < 10 failed auth attempts |
| 6 | Daily active users | KQL query #9 in `kql-queries.md` | Confirm no sudden drop (may indicate auth regression) |
| 7 | GitHub Actions pipeline | `gh run list --workflow=deploy.yml --limit 5` | Last 5 runs all green |
| 8 | Blob storage lifecycle | Azure portal > `arbreviews` > Lifecycle management | Policy active; no blobs older than 8 days |
| 9 | Key Vault secret expiry | Azure portal > `arb-keyvault` > Secrets | No secrets expiring within 30 days |
| 10 | Monthly cost tracking | Azure Cost Management | Remaining budget on track for < $60 |

Record results in the team's weekly operations log in Confluence. Escalate any failing checks to the on-call engineer immediately.
