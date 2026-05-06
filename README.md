# Rackspace Cloud Architecture Review Intelligence

> **Internal tool — Rackspace employees only.** This tool is built for Rackspace cloud architecture teams. Azure is the first supported review track; AWS and Google Cloud tracks are planned for future expansion.

> **Architecture Review Intelligence** — upload design docs, get WAF/CAF/ALZ findings, export a board-ready scorecard in minutes.

[![Live site](https://img.shields.io/badge/Live%20Site-Azure%20SWA-0078D4?style=flat-square&logo=microsoft-azure)](https://jolly-sea-014792b10.6.azurestaticapps.net/)
[![Demo](https://img.shields.io/badge/Demo-No%20sign--in%20required-00B7C3?style=flat-square)](https://jolly-sea-014792b10.6.azurestaticapps.net/demo)
[![Release](https://img.shields.io/github/v/release/upendra25312/AzureCheckLists?style=flat-square&color=28CA41)](https://github.com/upendra25312/AzureCheckLists/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/upendra25312/AzureCheckLists/azure-static-web-apps-jolly-sea-014792b10.yml?style=flat-square&label=Deploy)](https://github.com/upendra25312/AzureCheckLists/actions)

---

## What it does

Upload your architecture documents (HLD, SOW, PPTX, IaC, diagrams). The assistant reads them, produces evidence-grounded findings across **7 Azure WAF pillars**, and generates a scorecard your reviewer edits and approves — all in under 10 minutes.

| Without review intelligence | With Rackspace Cloud Architecture Review Intelligence |
|---|---|
| ARB review takes 2–3 days of manual work | Analysis completes in under 10 minutes |
| Findings live in emails and spreadsheets | One place, exportable as CSV / HTML / Markdown |
| May miss ALZ, HA/DR, or Zero Trust checks | All 7 WAF pillars checked every single time |
| Output reformatted per audience | Executive summary, action list, or full ARB pack |

**How it's different from alternatives:**
- **vs Azure Advisor** — Advisor analyses deployed resources; this reviews design documents *before* deployment
- **vs WAF Assessment tool** — That's a questionnaire you fill; this reads your docs and finds gaps for you
- **vs generic chat** — Purpose-built for Azure architecture governance, grounded in live Microsoft Learn docs, structured scorecard output

---

## Live demo

**No sign-in required:** https://jolly-sea-014792b10.6.azurestaticapps.net/demo

Shows a complete Contoso Financial Services — Azure Landing Zone review with score, findings, conditions to close, and export.

---

## Key features

- **Document upload** — PDF, DOCX, PPTX, XLSX, images, IaC, Jupyter notebooks, archives
- **7 WAF pillars** — Reliability, Security, Performance Efficiency, Cost Optimization, Operational Excellence, Experience, Sustainability
- **Evidence-linked findings** — every finding references the specific framework principle and a `learn.microsoft.com` URL
- **Human-led decisions** — reviewer accepts, overrides, or rejects each finding; the tool never decides
- **Export formats** — CSV, HTML, Markdown (board-ready scorecard pack)
- **Azure Service Explorer** — browse 100+ Azure services for instant WAF findings, no sign-in needed
- **Public demo** — full ARB workflow demonstrable without an account

---

## Azure services used

| Service | Role | SKU |
|---|---|---|
| Azure Static Web Apps | Hosting + Entra ID auth | Standard |
| Azure Document Intelligence | Document extraction | S0 |
| Azure Computer Vision | OCR fallback | S1 |
| Azure AI Search | Review corpus indexing | Free |
| Azure Storage | Review file staging (7-day auto-deletion) | LRS |
| Azure Functions | API backend | Consumption |
| Application Insights | Observability *(coming W1)* | Pay-per-use |

**Cost (current live deployment):** < USD 15/month. SWA Standard plan dominates; Azure AI Search on Free tier ($0); model and extraction services provisioned but not yet metered at scale. Confirmed against Azure Cost Management 2026-05-03.

> The two deployments share the same codebase. Full breakdown: [`docs/internal/cost-narrative-reconciliation-2026-04-29.md`](./docs/internal/cost-narrative-reconciliation-2026-04-29.md)

---

## Run locally

```bash
# Prerequisites: Node 20+, Azure Functions Core Tools v4, Azure CLI

git clone https://github.com/upendra25312/AzureCheckLists.git
cd AzureCheckLists

# Install dependencies
npm install

# Copy environment template and fill in your Azure resource values
cp .env.example .env.local
# Edit .env.local — set AZURE_DI_ENDPOINT, AZURE_DI_KEY, STORAGE_CONNECTION_STRING

# Start Next.js dev server
npm run dev
# → http://localhost:3000

# Start Functions backend (separate terminal)
cd api && func start
# → http://localhost:7071
```

### Environment variables

| Variable | Description |
|---|---|
| `AZURE_DI_ENDPOINT` | Azure Document Intelligence endpoint URL |
| `AZURE_DI_KEY` | Azure Document Intelligence API key |
| `AZURE_VISION_ENDPOINT` | Azure Computer Vision endpoint (OCR fallback) |
| `AZURE_VISION_KEY` | Azure Computer Vision API key |
| `AZURE_STORAGE_CONNECTION_STRING` | Azure Storage connection string |
| `NEXT_PUBLIC_APPINSIGHTS_CONNECTION_STRING` | Application Insights (optional for local) |

See [`infrastructure/ENVIRONMENT_VARIABLES.md`](./infrastructure/ENVIRONMENT_VARIABLES.md) for full details.

---

## Project structure

```
AzureCheckLists/
├── app/                    # Next.js 16 app router pages
│   ├── arb/                # ARB review workflow routes
│   ├── demo/               # Public demo (no auth)
│   └── services/           # Azure Service Explorer
├── src/
│   ├── components/         # React components
│   │   └── arb/            # ARB-specific components (findings, scorecard, evidence…)
│   └── lib/                # Auth, API helpers
├── api/                    # Azure Functions backend
├── docs/
│   ├── specs/              # Engineering contracts and data models
│   ├── architecture/       # Architecture diagrams and decisions
│   ├── security/           # Threat model (STRIDE)
│   └── operations/         # Runbook, KQL queries
├── infrastructure/         # Bicep IaC
│   ├── pilot.bicep         # Pilot environment (in progress)
│   └── DEPLOYMENT_GUIDE.md
└── tests/
    ├── e2e/                # Playwright end-to-end tests
    └── agent-eval/         # Agent determinism evaluation (in progress)
```

---

## Documentation

| Document | Description |
|---|---|
| [Product Definition](./docs/internal/product-definition-2026-04-29.md) | Canonical scope, naming, two-surface framing |
| [Architecture](./docs/architecture/architecture-design.md) | Technical architecture overview |
| [ARB API Contract](./docs/specs/arb-api-contract.md) | Backend API specification |
| [Scoring Model](./docs/specs/arb-scoring-model.md) | How WAF scores are calculated |
| [Deployment Guide](./infrastructure/DEPLOYMENT_GUIDE.md) | How to deploy to Azure |
| [Wiki](https://github.com/upendra25312/AzureCheckLists/wiki) | Team notes, reviews, sprint tracker |

---

## Roadmap

| Quarter | Focus |
|---|---|
| Q2 2026 | Production readiness: observability, IaC, agent eval framework, branch protection |
| Q3 2026 | Shared review persistence, audience-based export presets |
| Q4 2026 | Executive summary exports, portfolio-level reporting |
| 2027 | Collaboration, approval workflow, governance extensions |

Full roadmap: [`docs/architecture/future-roadmap.md`](./docs/architecture/future-roadmap.md)

---

## Security

- Authentication via Microsoft Entra ID (Azure Static Web Apps built-in)
- Files auto-deleted after 7 days — no long-term data retention
- Security policy: [SECURITY.md](./SECURITY.md)
- Threat model (STRIDE): [`docs/security/threat-model.md`](./docs/security/threat-model.md) *(in progress)*

---

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md). All changes via pull request — CI must pass before merge.

---

*Built by the Rackspace Azure architecture team. Internal tool for Rackspace employees.*
