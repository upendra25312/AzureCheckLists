# Act Runbook — 2026-05-03

**Status:** Pending execution by operator.
**Prepared by:** Microsoft Expert Azure Cloud Architect; Senior Project Manager; Azure AI Expert; Senior Director, Cloud Solutions Architecture.
**Relates to:** PDCA cycle 2026-05-03 — items requiring external system access (GitHub, Azure portal).

---

## Already completed in this session

| Item | File changed | What changed |
|---|---|---|
| README scope | `README.md` lines 31-39 | Replaced stale "out of scope" list with accurate v1 capabilities and deferred items matching `docs/internal/product-definition-2026-04-29.md` |
| xlsx risk mitigation | `api/src/shared/arb-review-store.js` | 10 MB pre-parse hard cap, 20-sheet limit, 500 K character output cap added to `extractSpreadsheetText()` |
| Foundry/MCP milestone | `api/src/functions/admin-copilot.js` | 501 response updated to name M2, M3 milestones and explicitly say "not current capability" |
| Foundry/MCP milestone | `docs/architecture/agent-contract.md` | M1/M2/M3 milestone table added under new "Milestone status" section |

---

## PR #7 — Dependabot actions/github-script 6 → 9

**Status:** Open, checks passing, awaiting merge.

**Blocker:** GitHub token used for CI does not have `workflow` scope. Without it, the merge will fail on any step that reads or writes workflow files.

**Fix sequence:**

```
1. Open https://github.com/settings/tokens (classic PAT) or
   https://github.com/settings/tokens?type=beta (fine-grained PAT).

2. Find the PAT used by the repo's Actions secrets
   (secret name: GITHUB_TOKEN is automatic; any custom PAT will be named
    in Settings > Secrets and variables > Actions).

3. Edit the PAT and add the "workflow" scope.

4. Save. No secret rotation needed — the token value is unchanged.

5. Re-run the failing check on PR #7 if it already failed, or merge directly
   if all checks are currently green:

   gh pr merge 7 --squash --repo upendra25312/AzureCheckLists
```

**Risk:** Low. Dependabot PR upgrades a GitHub Actions helper library only, not
application code. The change is version-pinned by Dependabot and has no effect
on the deployed product.

---

## PR #1 — feature/pricing-posture-hardening (opened 2026-04-10)

**Assessment:** Stale by 23 days. Before touching it:

```powershell
# Review what is in the PR
gh pr view 1 --repo upendra25312/AzureCheckLists
gh pr diff 1 --repo upendra25312/AzureCheckLists
```

**Decision rules:**

| Condition | Action |
|---|---|
| Changes are already in main (superseded) | Close with comment: "Superseded by commits on main." |
| Changes conflict with current staticwebapp.config.json or pricing APIs | Close with comment explaining the conflict. |
| Changes are additive and still relevant | Rebase, resolve conflicts, merge. |

**Default recommendation:** Close. The pricing posture work identified in April has
been addressed through separate commits. A 23-day-old unrebased branch from a
now-evolved codebase is more likely to conflict than to add value.

```powershell
gh pr close 1 --comment "Superseded by pricing and posture hardening commits on main. Closing to keep the PR queue clean." --repo upendra25312/AzureCheckLists
```

---

## Azure Cost Management — actual MTD and previous-month numbers

**Blocked by:** Stale Az PowerShell token (SharedTokenCacheCredential failure documented in `cost-reconciliation-run-2026-05-03.md`).

**Fix sequence:**

```powershell
# Step 1 — Re-authenticate (replace placeholders)
Connect-AzAccount `
  -Tenant '<your-tenant-id>' `
  -Subscription '<your-subscription-id>'

# Confirm token works
Get-AzAccessToken -ResourceUrl 'https://management.azure.com/'
```

```powershell
# Step 2 — Month-to-date actual cost by service
$scope = '/subscriptions/<subscription-id>/resourceGroups/Azure-Review-Checklists-RG'
$body = @{
  type      = 'ActualCost'
  timeframe = 'MonthToDate'
  dataset   = @{
    granularity = 'None'
    aggregation = @{ totalCost = @{ name = 'Cost'; function = 'Sum' } }
    grouping    = @(@{ type = 'Dimension'; name = 'ServiceName' })
  }
} | ConvertTo-Json -Depth 10

$result = Invoke-AzRestMethod -Method POST `
  -Path "$scope/providers/Microsoft.CostManagement/query?api-version=2023-11-01" `
  -Payload $body

($result.Content | ConvertFrom-Json).properties.rows |
  ForEach-Object { [PSCustomObject]@{ Service = $_[1]; Cost = [math]::Round($_[0], 2) } } |
  Sort-Object Cost -Descending | Format-Table -AutoSize
```

```powershell
# Step 3 — Previous calendar month
$body2 = $body | ConvertFrom-Json
$body2.timeframe = 'BillingMonthToDate'   # or use 'Custom' with timePeriod
$result2 = Invoke-AzRestMethod -Method POST `
  -Path "$scope/providers/Microsoft.CostManagement/query?api-version=2023-11-01" `
  -Payload ($body2 | ConvertTo-Json -Depth 10)
($result2.Content | ConvertFrom-Json).properties.rows | ...
```

**Decision rules after getting actual numbers (from cost-reconciliation-run-2026-05-03.md):**

| Condition | Action |
|---|---|
| MTD run-rate ≤ USD 60 | Pilot tier confirmed. No changes needed. |
| AI Search is dominant fixed cost with no active RAG workload | Downshift or delete AI Search resource. |
| Document Intelligence spend is non-trivial and scanned docs not in scope | Disable by workflow policy before changing infra. |
| Foundry / OpenAI variable cost dominates | Add token budgets and per-review cost telemetry first. |
| MTD run-rate exceeds USD 700 (production tier cap) | Escalate immediately; freeze AI services until reviewed. |

**Reminder:** Do not quote a monthly cost figure externally until actual numbers are confirmed.

---

## Public demo path / screenshot evidence

**Current state:** The authenticated workflow has no public access path. Reviewers cannot evaluate the ARB workflow without an Entra account.

**Minimum viable options (choose one):**

| Option | Effort | Risk |
|---|---|---|
| Add `public/demo/` static HTML screenshots with sample findings and scorecard | 1–2 hours | None — no auth required, no live data |
| Record a Loom or MP4 walkthrough and link from README | 30 minutes | None |
| Add a `/demo` route that renders a hardcoded mock review (use existing `src/arb/mock-review.ts` data) | 2–4 hours | Low — mock data only, no blob/AI calls |

**Recommended:** Use the mock-review route. `src/arb/mock-review.ts` already exists. A `/demo` page that renders it without auth gives reviewers a real product experience without exposing production data.

The demo route should be whitelisted in `public/staticwebapp.config.json` under the `allowedRoles: ["anonymous"]` block alongside the existing health check route.
