# Cost Actuals — 2026-05-03

**Status:** Confirmed. Actual Azure Cost Management data retrieved.
**Scope:** Subscription `f609eb5b-df3e-4fab-9a1b-9a8fea2f157f`, resource group `azure-review-checklists-rg`.
**Period:** Month-to-date (May 1–3, 2026). Previous month (April): zero billed spend — resources stood up in May.
**Prepared by:** Microsoft Expert Azure Cloud Architect; Senior PM; Azure AI Expert; Senior Director, Cloud Solutions Architecture.
**Closes:** Cost story open item from PDCA check 2026-05-03.

---

## MTD actual cost — azure-review-checklists-rg

| Resource | Service | Cost (INR) | Cost (USD ~83.5) |
|---|---|---|---|
| azure-review-checklists (SWA Standard) | Azure App Service | 97.44 | $1.17 |
| azreviewcheckapi01 (Storage) | Storage | 0.63 | $0.01 |
| azure-review-checklists-api (Functions) | Functions | 0.00 | $0.00 |
| arb-review-search (AI Search Free tier) | Azure Cognitive Search | 0.00 | $0.00 |
| **Total** | | **98.07 INR** | **~$1.17 USD** |

**3-day run-rate projects to ~$11.70 USD/month** (dominated entirely by SWA Standard at ~$9/month flat fee).

---

## Full subscription MTD (non-zero rows only)

| Resource Group | Service | Cost (INR) |
|---|---|---|
| azure-review-checklists-rg | Azure App Service | 97.44 |
| azure-review-checklists-rg | Storage | 0.63 |
| azure-review-checklists-rg | Functions | 0.00 |
| mylearnings *(unrelated)* | Storage | 0.20 |
| defaultresourcegroup-cus *(unrelated)* | Log Analytics | 0.05 |
| ai-learning-hub *(unrelated)* | Bandwidth | 0.05 |
| ai-learning-hub *(unrelated)* | Storage | 0.02 |
| g-azure-city-guide *(unrelated)* | Storage | 0.01 |

No Azure OpenAI, Document Intelligence, Foundry, or Application Insights charges appear anywhere in the subscription MTD.

---

## Key findings

### 1. Pilot target: CONFIRMED

The project is **well under the USD 60/month pilot envelope**. At current run-rate the monthly bill is ~$11.70 USD, entirely from the SWA Standard plan.

### 2. AI services: zero metered usage

The following resources exist in the resource group but show $0 spend:
- `arb-review-search` (Azure AI Search) — likely on the free tier (up to 50 MB index)
- `azure-review-checklists-api` (Functions) — Flex Consumption, zero invocations billed

The following resources were listed in the resource inventory but do not appear in Cost Management:
- `arb-document-intelligence` (Document Intelligence)
- `azreviewchecklistsopenaicu01` (Azure OpenAI)
- `upend-mnkmx38y-swedencentral` (Azure AI Foundry account)
- `azure-review-checklists-admin` (Azure AI Foundry project)
- Application Insights

**Interpretation:** Either these resources are deployed in a different subscription, or they have had zero API invocations since the resource group was created and therefore have no metered cost to report.

### 3. Production tier not yet active

The USD 500–700/month Production tier estimate (from `infrastructure/README.md`) applies to a full-load scenario with:
- AI Search Standard (S1): ~$250/month
- Document Intelligence (S0): metered
- Azure OpenAI GPT-4o: metered per 1M tokens
- Application Insights with daily cap lifted

None of those are incurring cost today. The USD 500–700 figure is a **design-time ceiling**, not the current operational cost.

---

## Decision

**No cost-optimization changes required.** The pilot tier is operating within the approved envelope. If AI Search, Document Intelligence, or OpenAI spend becomes visible in a future Cost Management pull, revisit per the decision rules in `act-runbook-2026-05-03.md`.

**Safe to state externally:** "Current deployment runs under USD 15/month on the Standard Static Web Apps plan with no active AI metering."

**Do not state:** "Under USD 60/month" without adding "with AI services provisioned but not yet metered at scale."

---

## Exchange rate note

INR/USD rate used: 83.5 (spot, 2026-05-03). All USD figures are approximate.
