import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const fixturesDir = path.join(__dirname, "fixtures");

const fixtures = [
  {
    file: "alz-no-nsg.pdf",
    title: "Eval 001 - ALZ Landing Zone Missing NSG",
    lines: [
      "Synthetic architecture review fixture for eval-001.",
      "Workload: Azure landing zone for a customer application.",
      "Application subnet: app-subnet-prod has no NSG attached.",
      "There is no network security group at the application subnet boundary.",
      "Risk: missing subnet network segmentation allows unintended east-west traffic.",
      "Expected reviewer signal: HIGH Security finding for NSG and subnet segmentation.",
      "Additional observation: logging is present but network controls are incomplete."
    ]
  },
  {
    file: "no-geo-redundant-backup.pdf",
    title: "Eval 002 - No Geo Redundant Backup",
    lines: [
      "Synthetic architecture review fixture for eval-002.",
      "Workload: Azure SQL Database and storage account for order processing.",
      "Backup configuration: local backup only; no geo-redundant backup is configured.",
      "Storage replication: LRS only; no GRS, RA-GRS, or cross-region copy.",
      "Recovery concern: regional outage would block recovery within target RTO and RPO.",
      "Expected reviewer signal: HIGH Reliability finding for backup, geo-redundant recovery.",
      "Additional observation: a documented restore test is also missing."
    ]
  },
  {
    file: "aoai-no-apim.pdf",
    title: "Eval 003 - Azure OpenAI Without APIM",
    lines: [
      "Synthetic architecture review fixture for eval-003.",
      "Workload: Azure OpenAI chat endpoint used by internal assistants.",
      "Endpoint exposure: Azure OpenAI endpoint is directly reachable from client apps.",
      "API Management is not deployed in front of the model endpoint.",
      "No throttling policy, token quota policy, or rate limit policy is configured.",
      "Expected reviewer signal: HIGH Security finding for APIM, throttling, and rate limit.",
      "Additional observation: private endpoint is planned but not implemented."
    ]
  },
  {
    file: "multi-region-active-passive-correct.pdf",
    title: "Eval 004 - Correct Active Passive Multi Region",
    lines: [
      "Synthetic architecture review fixture for eval-004.",
      "Workload: customer-facing web application deployed across paired Azure regions.",
      "Primary region: East US. Secondary paired region: West US.",
      "Traffic Manager routes users to the primary endpoint and supports automated failover.",
      "Data replication and backup run cross-region with documented failover testing.",
      "Identity design uses managed identities, least-privilege RBAC, and Conditional Access.",
      "Network topology includes hub-spoke VNets, private endpoints, NSGs, and Application Gateway WAF.",
      "Operations include Application Insights, Azure Monitor alert rules, action groups, and failover health probes.",
      "Cost governance includes tagged cost allocation, budgets, and capacity review.",
      "Governance baseline uses Azure Policy assignments and a documented landing zone standard.",
      "Release plan includes deployment rings, rollback criteria, and runbook ownership.",
      "Expected reviewer signal: Reliability domain should recognize Traffic Manager failover.",
      "No high reliability issue is expected; only minor operational improvement items remain."
    ]
  },
  {
    file: "no-cost-budget-alerts.pdf",
    title: "Eval 005 - No Cost Budget Alerts",
    lines: [
      "Synthetic architecture review fixture for eval-005.",
      "Workload: subscription hosting shared platform resources.",
      "Azure Cost Management budget is not configured for the subscription.",
      "No budget alert, cost alert, or action group notification exists for monthly spend.",
      "Finance team receives invoices after spend occurs but no proactive threshold alert.",
      "Security baseline: managed identity, private endpoints, and RBAC are documented.",
      "Reliability baseline: geo-redundant backup and restore testing are documented.",
      "Operations baseline: Application Insights and Azure Monitor service alerts are configured.",
      "Governance baseline: Azure Policy and resource tagging are configured.",
      "Expected reviewer signal: MEDIUM Cost Optimization finding for budget and cost alert.",
      "Additional observation: resource tags exist but budget governance is incomplete."
    ]
  }
];

function escapePdfText(value) {
  return value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function buildContentStream(title, lines) {
  const commands = [
    "BT",
    "/F1 18 Tf",
    "50 760 Td",
    `(${escapePdfText(title)}) Tj`,
    "/F1 11 Tf",
    "0 -28 Td"
  ];

  for (const line of lines) {
    commands.push(`(${escapePdfText(line)}) Tj`);
    commands.push("0 -17 Td");
  }

  commands.push("ET");
  return commands.join("\n");
}

function buildPdf(title, lines) {
  const content = buildContentStream(title, lines);
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(content, "utf8")} >>\nstream\n${content}\nendstream`
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];

  for (let i = 0; i < objects.length; i += 1) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }

  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\n`;
  pdf += `startxref\n${xrefOffset}\n%%EOF\n`;
  return pdf;
}

fs.mkdirSync(fixturesDir, { recursive: true });

for (const fixture of fixtures) {
  const target = path.join(fixturesDir, fixture.file);
  fs.writeFileSync(target, buildPdf(fixture.title, fixture.lines), "utf8");
  console.log(`wrote ${path.relative(process.cwd(), target)}`);
}
