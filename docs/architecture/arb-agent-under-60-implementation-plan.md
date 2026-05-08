> **Cost claim notice (2026-04-29):** This document describes the **Pilot tier** ($25–60/month). The repo also documents a **Production tier** ($500–700/month) deployed by `infrastructure/main.bicep`. See [`../internal/cost-narrative-reconciliation-2026-04-29.md`](../internal/cost-narrative-reconciliation-2026-04-29.md) before quoting cost figures externally.

# ARB Agent Under 60 USD Implementation Plan

## 1. Goal

Implement an ARB review workflow inside the current Azure Checklists repo without introducing a monthly platform baseline that exceeds 60 USD.

## 2. Delivery Principles

- reuse the current production Azure OpenAI resource
- keep fixed-cost services near zero
- prefer code-owned rules over managed retrieval services
- ship useful review outputs before adding advanced automation
- keep every phase independently testable

## 3. Phase Plan

## Phase 0. Data Contract and Review Model

Deliver:

- ARB review entity
- document inventory entity
- evidence map entity
- findings schema
- scorecard schema
- export schema

Repo targets:

- `src/types.ts`
- `api/src/shared/`
- `Task tracker/` docs if schema references need formal capture

Exit criteria:

- review state model is stable enough for frontend and backend work

## Phase 1. Upload and Persistence

Deliver:

- ARB review creation endpoint
- upload endpoint or SAS-based upload flow
- Blob persistence to `input-arb-files`
- Table Storage metadata for file inventory and review state

Exit criteria:

- a user can create a review and upload supporting files

## Phase 2. Text Extraction and Evidence Normalization

Deliver:

- text extraction for PDF, DOCX, PPTX, TXT, and Markdown
- document section normalization
- evidence objects keyed by review and document
- unsupported-file and low-evidence flags

Budget rule:

- do not enable OCR in this phase

Exit criteria:

- uploaded text-based files produce normalized evidence packages

## Phase 3. Rule Matching and Deterministic Scoring

Deliver:

- curated checklist JSON for WAF, CAF, and internal review rules
- mapping from evidence to checklist categories
- score computation in Functions
- critical blocker detection
- missing-evidence detection

Exit criteria:

- the backend can produce findings and a scorecard without calling the model

## Phase 4. AI Synthesis Layer

Deliver:

- Azure OpenAI synthesis call for board-style summary
- optional Microsoft Learn MCP lookup for current Azure guidance
- merged output combining deterministic score plus AI-generated narrative

Budget rule:

- one synthesis pass per review version
- cache repeated Learn lookups where practical

Exit criteria:

- the system can produce a readable ARB report with grounded Azure guidance

## Phase 5. Review UI and Exports

Deliver:

- review dashboard
- findings list
- scorecard view
- leadership summary view
- Markdown and JSON export options

Exit criteria:

- a reviewer can upload, inspect findings, and download outputs from the app

## Phase 6. Optional Foundry Wrapping

Deliver:

- optional single-agent Foundry packaging of the existing prompt
- same input contract as the Function-driven workflow

Budget rule:

- no File Search dependency
- no separate managed retrieval tier as a default

Exit criteria:

- Foundry is optional operational packaging, not a blocking dependency

## 4. Backlog by Area

### Frontend

- add ARB review creation route
- add upload panel
- add document inventory panel
- add findings and scorecard components
- add export action surface

### Backend

- add ARB review endpoints
- add upload registration
- add extraction pipeline
- add rules engine
- add synthesis endpoint
- add export writers

### Data

- curate WAF mapping JSON
- curate CAF mapping JSON
- curate internal checklist JSON
- define evidence taxonomy

### AI

- add ARB system prompt
- add context pack builder
- add Learn MCP adapter
- add response validator

## 5. Suggested File Targets

Backend:

- `api/src/functions/arb*.js`
- `api/src/shared/arb-*.js`

Frontend:

- `app/arb/`
- `src/components/arb/`
- `src/lib/arb/`

Rule content:

- `data/arb-rules/`

## 6. Acceptance Criteria

- uploads are persisted to Blob Storage
- review metadata is persisted to Table Storage
- supported documents produce extractable text
- the backend generates deterministic findings and scorecards
- Azure OpenAI adds a board-quality narrative summary
- outputs are downloadable from the UI
- the monthly baseline remains below the target envelope

## 7. What Not To Build First

Do not make these first-release dependencies:

- OCR-heavy ingestion
- Azure AI Search Basic
- multi-agent orchestration
- autonomous remediation agents
- broad enterprise workflow approvals
- human reviewer routing logic

## 8. Recommended Sequence

1. Review schemas and storage model
2. Upload and persistence
3. Extraction and normalization
4. Deterministic rules and scoring
5. AI synthesis and Learn grounding
6. Review UI and exports
7. Optional Foundry packaging

## 9. Delivery Outcome

At the end of this plan, Azure Checklists gains an ARB capability that is practical, explainable, and cost-controlled without waiting for a heavier Foundry-first platform build.

## 10. Codex Implementation Prompt Addendum: Required MCP Server Usage

Microsoft Learn MCP should be used for official Microsoft documentation validation. Azure MCP should be used for checking actual Azure resources, RBAC, storage, AI Search, Foundry setup, and configuration. Microsoft Learn MCP is a remote MCP server with no authentication requirement, while Azure MCP uses Azure authentication and RBAC through Entra ID / Azure Identity.

Source: [Microsoft Learn MCP Server overview](https://learn.microsoft.com/en-us/training/support/mcp)

### Required MCP Server Usage

You must use both MCP servers if they are available in the Codex environment:

1. Microsoft Learn MCP Server
2. Azure MCP Server

Do not rely only on memory or generic assumptions.

Use Microsoft Learn MCP for official Microsoft documentation and service guidance.

Use Azure MCP Server for live Azure resource inspection, validation, and configuration checks in the target subscription.

### MCP Server Purposes

#### 1. Microsoft Learn MCP Server

Use Microsoft Learn MCP Server to verify current Microsoft guidance for:

- Azure AI Foundry Agents
- Foundry IQ
- Azure Blob Storage knowledge sources
- Azure AI Search indexing and permissions
- Azure Static Web Apps limitations
- Azure Functions and Durable Functions
- Azure Well-Architected Framework
- Cloud Adoption Framework
- Azure Landing Zones
- Azure Monitor
- Azure Policy
- Managed Identity
- RBAC
- Private networking
- Azure Site Recovery, Backup, DR, and resiliency patterns

Microsoft Learn MCP must be used before making claims about Microsoft service limits, supported file types, required RBAC roles, preview limitations, or recommended architecture patterns.

#### 2. Azure MCP Server

Use Azure MCP Server to inspect or validate actual Azure resources in this subscription:

```text
Subscription ID: f609eb5b-df3e-4fab-9a1b-9a8fea2f157f
Resource Group: Azure-Review-Checklists-RG
Storage Account: azreviewcheckapi01
Storage Container: arb-agent-knowledge
Azure AI Search Service: arb-review-search
```

Use Azure MCP Server to check:

- Whether the resource group exists
- Whether the storage account exists
- Whether the container exists
- Whether the three ARB knowledge files exist in the container
- Whether Azure AI Search `arb-review-search` exists
- Whether Azure AI Search managed identity is enabled
- Whether RBAC role assignments are present
- Whether the storage account networking allows required access
- Whether Azure AI Search can read from the Blob container
- Whether required model deployments exist if accessible
- Whether the setup is ready for Foundry IQ knowledge source creation

### MCP Configuration Guidance

If Codex supports MCP configuration, configure these servers before implementation.

#### Microsoft Learn MCP Server

Use the Microsoft Learn MCP remote endpoint:

```json
{
  "mcpServers": {
    "microsoft-learn": {
      "type": "http",
      "url": "https://learn.microsoft.com/api/mcp"
    }
  }
}
```

#### Azure MCP Server

Use Azure MCP Server through package execution.

```json
{
  "mcpServers": {
    "azure-mcp": {
      "command": "npx",
      "args": [
        "-y",
        "@azure/mcp@latest",
        "server",
        "start"
      ]
    }
  }
}
```

If the Codex environment uses a different MCP configuration format, adapt the configuration but keep the same intent:

- Microsoft Learn MCP: official Microsoft documentation lookup
- Azure MCP: authenticated Azure resource inspection and management

### Azure Authentication Requirement

Before using Azure MCP Server, authenticate to Azure.

Use one of the supported methods:

```bash
az login
az account set --subscription f609eb5b-df3e-4fab-9a1b-9a8fea2f157f
az account show
```

Do not proceed with Azure resource validation if authentication fails.

Do not guess the Azure state.

If Azure MCP Server is unavailable, use Azure CLI as fallback and clearly report that MCP validation was not available.

### Required Azure MCP Validation Tasks

Use Azure MCP Server or Azure CLI fallback to validate the following.

#### 1. Validate resource group

Check:

```text
Azure-Review-Checklists-RG
```

Expected result:

- Resource group exists
- Correct subscription is selected

#### 2. Validate storage account

Check:

```text
azreviewcheckapi01
```

Expected result:

- Storage account exists
- Storage account is in the expected resource group
- Network rules do not block required access

#### 3. Validate Blob container

Check:

```text
arb-agent-knowledge
```

Expected result:

- Container exists
- Container contains these files:

```text
azure_arb_review_rubrics_v1_1.md
azure_arb_runtime_tooling_guidance_v1_1.md
azure_arb_output_schema_v1_1.json
```

#### 4. Validate Azure AI Search

Check:

```text
arb-review-search
```

Expected result:

- Azure AI Search service exists
- Search service is active
- Managed identity is enabled
- Search service can be used by Foundry IQ

#### 5. Validate RBAC

Check role assignments for:

- Azure AI Search managed identity
- Foundry project managed identity, if discoverable
- Current user / service principal

Required roles to validate:

```text
Storage Blob Data Reader
Search Service Contributor
Search Index Data Contributor
Search Index Data Reader
```

Expected scope:

```text
/subscriptions/f609eb5b-df3e-4fab-9a1b-9a8fea2f157f/resourceGroups/Azure-Review-Checklists-RG
```

or tighter resource-level scopes where practical.

#### 6. Validate model deployments

If accessible, validate that these deployments exist and are usable:

```text
text-embedding-3-large
gpt-4.1-mini
```

If they do not exist, report the issue and recommend selecting available deployments in Foundry IQ.

### Required Microsoft Learn MCP Validation Tasks

Use Microsoft Learn MCP Server to verify official guidance for:

1. Foundry IQ knowledge source setup
2. Azure Blob Storage as a knowledge source
3. Azure AI Search role requirements
4. Azure AI Search managed identity access to Blob Storage
5. Azure Static Web Apps API duration limits
6. Azure Functions / Durable Functions recommendation for async processing
7. Supported file types for Foundry File Search or knowledge retrieval
8. Microsoft Learn MCP Server behavior and limitations
9. Azure MCP Server behavior and authentication model

For each material recommendation, include the Microsoft Learn source title and URL in the implementation summary.

Do not include unsupported or fabricated Microsoft documentation links.

### Implementation Behavior Rules

1. Use Microsoft Learn MCP before making documentation-based claims.
2. Use Azure MCP before making claims about actual deployed Azure resources.
3. If either MCP server is unavailable, report that clearly.
4. Do not fake MCP validation.
5. Do not assume resources exist if they were not validated.
6. Do not weaken networking or RBAC security automatically.
7. Do not create long-lived SAS tokens.
8. Prefer managed identity and least privilege.
9. If RBAC changes are required, make them idempotent.
10. If a manual Foundry portal step is required, provide exact portal steps.

### Required Output From Codex

After implementation or validation, provide:

```text
MCP usage summary:
- Microsoft Learn MCP used: Yes/No
- Azure MCP used: Yes/No
- Azure CLI fallback used: Yes/No

Microsoft Learn references checked:
- Title:
- URL:
- Used for:

Azure resources validated:
- Resource group:
- Storage account:
- Blob container:
- Azure AI Search:
- Managed identity:
- RBAC:
- Model deployments:

Changes made:
- Files changed:
- Azure configuration changed:
- Role assignments created:
- Knowledge source status:

Issues found:
- Failed step:
- Error:
- Likely cause:
- Recommended fix:

Manual steps still required:
- Step 1:
- Step 2:

Final status:
- Ready / Not Ready
```

### Do Not Proceed Conditions

Stop and report clearly if:

- Azure authentication fails
- Subscription context is wrong
- Storage account is missing
- Blob container is missing
- Required files are missing
- Azure AI Search service is missing
- Required RBAC cannot be assigned
- Foundry IQ knowledge source cannot be created
- Microsoft Learn MCP and Azure MCP are both unavailable

Practical constraint: Codex can only use these MCP servers if the Codex environment has MCP support and the servers are configured. If MCP is not available, fall back to Azure CLI for Azure state checks and Microsoft Learn links for documentation checks, then report the fallback clearly.
