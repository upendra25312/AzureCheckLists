# Agent Evaluation Framework

This framework tests whether the Azure Review Assistant ARB agent produces
**deterministic, consistent findings** for known architecture scenarios. Each
test case ("eval case") describes an architecture document with a known
deficiency or strength and asserts that the agent output must (or must not)
contain specific findings, domains, severity distributions, and WAF scores.

---

## Why This Exists

LLM-powered agents are non-deterministic by nature. This framework enforces a
regression boundary: given a fixture document whose characteristics are fully
understood, the agent must reliably surface the expected findings within
acceptable score bounds, and must never hallucinate entities that are not in
the document.

---

## Directory Layout

```
tests/agent-eval/
  README.md          — this file
  cases.json         — 20 test case definitions
  generate-synthetic-fixtures.mjs
                     — deterministic generator for committed synthetic fixtures
  runner.ts          — TypeScript evaluation runner
  fixtures/
    *.pdf / *.docx   — architecture fixture documents
```

---

## Prerequisites

- Node.js >= 20
- The ARB API must be reachable. By default the runner targets
  `http://localhost:7071` (Azure Functions local emulator). Set the
  environment variable `ARB_BASE_URL` to override.
- Set `ARB_API_KEY` if the local emulator requires a function key.
- Node.js 22+ runs the TypeScript runner through Node's built-in
  type-stripping support. No global TypeScript runner is required.

---

## Running the Evaluation Suite

### Run all 20 cases

```bash
npm run eval
```

### Run a single case

```bash
npm run eval -- --case eval-001
```

### Run the first five committed fixtures

```bash
npm run eval -- --first 5
```

### Dry-run (validates cases.json structure without calling the API)

```bash
npm run eval:dry-run
```

### Generate committed synthetic fixtures

```bash
npm run eval:fixtures
```

The repository commits the first five synthetic, non-customer fixtures used by
`eval-001` through `eval-005`. Additional real or customer-derived fixtures
remain ignored by default and should be stored through a secured fixture source.

### Environment overrides

```bash
ARB_BASE_URL=https://my-func-app.azurewebsites.net \
ARB_API_KEY=abc123 \
npm run eval
```

For deployed ARB routes that require Static Web Apps authentication, pass an
eval-only client principal:

```bash
ARB_BASE_URL=https://my-static-web-app.azurestaticapps.net \
ARB_EVAL_AUTH=synthetic \
ARB_EVAL_USER_ID=agent-eval-user \
ARB_EVAL_USER_DETAILS=agent-eval@local \
npm run eval -- --first 5
```

If a real encoded `x-ms-client-principal` value is available, set
`ARB_CLIENT_PRINCIPAL` instead of `ARB_EVAL_AUTH=synthetic`.

---

## Pass / Fail Criteria

A case **passes** when ALL of the following are true:

| Check | Description |
|---|---|
| `expected_findings` | Every keyword or finding-ID listed appears in at least one finding title or finding statement (case-insensitive substring match). |
| `expected_domains` | Every WAF domain listed appears in at least one finding's `domain` field. |
| `expected_min_score` | The review `overallScore` is >= the minimum. |
| `expected_max_score` | The review `overallScore` is <= the maximum. |
| `must_not_contain` | None of the listed strings appear anywhere in the serialised findings output (hallucination guard). |
| `expected_severity_distribution` | Positive counts are minimum expected severity signals. `Critical: 0` and `High: 0` are strict absence guards for positive scenarios. Extra medium/low advisory findings are allowed. |

A case **fails** when any of the above checks is not satisfied. The runner
prints a per-check breakdown so you can see exactly which assertion caused
the failure.

The process exits with **code 1** if one or more cases fail, making this
suitable for CI gates.

---

## Adding a New Test Case

1. Place a new fixture document in `tests/agent-eval/fixtures/` and note its
   filename.
2. Open `cases.json` and append a new entry. Follow the schema:

   ```jsonc
   {
     "id": "eval-021",
     "description": "One-sentence description of the scenario.",
     "fixture": "your-fixture-filename.pdf",
     "expected_findings": ["keyword or finding ID"],
     "expected_domains": ["Security"],
     "expected_min_score": 0,
     "expected_max_score": 50,
     "must_not_contain": ["hallucination example"],
     "expected_severity_distribution": {
       "HIGH": 1,
       "MEDIUM": 0,
       "LOW": 0
     }
   }
   ```

3. Run `npm run eval:dry-run -- --case eval-021` to validate
   the JSON structure.
4. Run `npm run eval -- --case eval-021` against a live API
   instance with the fixture uploaded to confirm the case passes.

---

## CI Integration

Add the following to your Azure Static Web Apps / GitHub Actions workflow
after the API is deployed and seeded:

```yaml
- name: Run agent evaluation
  run: npm run eval
  env:
    ARB_BASE_URL: ${{ vars.ARB_EVAL_BASE_URL }}
    ARB_API_KEY: ${{ secrets.ARB_EVAL_API_KEY }}
```

The step will fail the pipeline if any case regresses.

---

## Notes

- Only synthetic, non-customer fixtures are committed. Customer-derived
  fixtures remain ignored by default and should be stored in a secured fixture
  source.
- Severity distribution checks are intentionally signal-based for live LLM
  output: cases require the expected blocker severity to appear, while positive
  fixtures can still enforce zero Critical/High findings.
- The runner creates a temporary ARB review for each case, uploads the fixture,
  triggers extraction and agent review, then reads findings before deleting
  the review. Reviews are cleaned up even when a case fails.
