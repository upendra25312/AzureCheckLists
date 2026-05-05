# ============================================================================
# Import blocks — Terraform 1.5+
#
# These blocks tell Terraform to adopt existing Azure resources into state
# without destroying and re-creating them.
#
# Workflow:
#   1. terraform init
#   2. terraform plan          ← Terraform generates import+diff plan
#   3. terraform apply         ← Resources are imported; config drift is fixed
#
# If a resource's current configuration differs from what's declared in .tf
# files, Terraform will show a diff and ask to reconcile. Adjust variable
# defaults or resource attributes to match the live state before applying.
# ============================================================================

locals {
  sub  = "f609eb5b-df3e-4fab-9a1b-9a8fea2f157f"
  rg   = "Azure-Review-Checklists-RG"
  rg_lc = "azure-review-checklists-rg"  # lower-case form used for Foundry resources
}

# ── Storage ───────────────────────────────────────────────────────────────────

import {
  id = "/subscriptions/${local.sub}/resourceGroups/${local.rg}/providers/Microsoft.Storage/storageAccounts/azreviewcheckapi01"
  to = azurerm_storage_account.main
}

import {
  id = "/subscriptions/${local.sub}/resourceGroups/${local.rg}/providers/Microsoft.Storage/storageAccounts/azreviewcheckapi01/blobServices/default/containers/arb-inputfiles"
  to = azurerm_storage_container.input
}

import {
  id = "/subscriptions/${local.sub}/resourceGroups/${local.rg}/providers/Microsoft.Storage/storageAccounts/azreviewcheckapi01/blobServices/default/containers/arb-outputfiles"
  to = azurerm_storage_container.output
}

import {
  id = "/subscriptions/${local.sub}/resourceGroups/${local.rg}/providers/Microsoft.Storage/storageAccounts/azreviewcheckapi01/tableServices/default/tables/arbreviews"
  to = azurerm_storage_table.reviews
}

import {
  id = "/subscriptions/${local.sub}/resourceGroups/${local.rg}/providers/Microsoft.Storage/storageAccounts/azreviewcheckapi01/tableServices/default/tables/arbexports"
  to = azurerm_storage_table.exports
}

# ── Compute ───────────────────────────────────────────────────────────────────

import {
  id = "/subscriptions/${local.sub}/resourceGroups/${local.rg}/providers/Microsoft.Web/serverFarms/ASP-AzureReviewChecklistsRG-70d1"
  to = azurerm_service_plan.main
}

import {
  id = "/subscriptions/${local.sub}/resourceGroups/${local.rg}/providers/Microsoft.Web/sites/azure-review-checklists-api"
  to = azurerm_linux_function_app.api
}

# ── Monitoring ────────────────────────────────────────────────────────────────

import {
  id = "/subscriptions/${local.sub}/resourceGroups/${local.rg}/providers/Microsoft.Insights/components/azure-review-checklists-api"
  to = azurerm_application_insights.main
}

import {
  id = "/subscriptions/${local.sub}/resourceGroups/${local.rg}/providers/microsoft.insights/actiongroups/Application Insights Smart Detection"
  to = azurerm_monitor_action_group.smart_detection
}

import {
  id = "/subscriptions/${local.sub}/resourceGroups/${local.rg}/providers/microsoft.alertsmanagement/smartDetectorAlertRules/Failure Anomalies - azure-review-checklists-api"
  to = azurerm_monitor_smart_detector_alert_rule.failure_anomalies
}

# ── Search ────────────────────────────────────────────────────────────────────

import {
  id = "/subscriptions/${local.sub}/resourceGroups/${local.rg}/providers/Microsoft.Search/searchServices/arb-review-search"
  to = azurerm_search_service.main
}

# ── Cognitive Services ────────────────────────────────────────────────────────

import {
  id = "/subscriptions/${local.sub}/resourceGroups/${local.rg}/providers/Microsoft.CognitiveServices/accounts/arb-vision-service"
  to = azurerm_cognitive_account.vision
}

import {
  id = "/subscriptions/${local.sub}/resourceGroups/${local.rg}/providers/Microsoft.CognitiveServices/accounts/arb-document-intelligence"
  to = azurerm_cognitive_account.doc_intelligence
}

import {
  id = "/subscriptions/${local.sub}/resourceGroups/${local.rg}/providers/Microsoft.CognitiveServices/accounts/arb-doc-intelligence"
  to = azurerm_cognitive_account.doc_intelligence_legacy
}

import {
  id = "/subscriptions/${local.sub}/resourceGroups/${local.rg}/providers/Microsoft.CognitiveServices/accounts/azreviewchecklistsopenaicu01"
  to = azurerm_cognitive_account.openai
}

# ── Frontend ──────────────────────────────────────────────────────────────────

import {
  id = "/subscriptions/${local.sub}/resourceGroups/${local.rg}/providers/Microsoft.Web/staticSites/azure-review-checklists"
  to = azurerm_static_web_app.frontend
}

# ── AI Foundry (Sweden Central) ───────────────────────────────────────────────

import {
  id = "/subscriptions/${local.sub}/resourceGroups/${local.rg_lc}/providers/Microsoft.CognitiveServices/accounts/upend-mnkmx38y-swedencentral"
  to = azurerm_ai_foundry.hub
}

import {
  id = "/subscriptions/${local.sub}/resourceGroups/${local.rg_lc}/providers/Microsoft.CognitiveServices/accounts/upend-mnkmx38y-swedencentral/projects/azure-review-checklists-admin"
  to = azurerm_ai_foundry_project.admin
}

# ── Dashboard ─────────────────────────────────────────────────────────────────
# The portal dashboard (01a2b5b4-...-dashboard) is auto-generated by App
# Insights and is cosmetic only. It is intentionally excluded from Terraform
# management to avoid overwriting customisations made in the portal.
# If you need to manage it, add an azapi_resource block targeting:
#   Microsoft.Portal/dashboards@2020-09-01-preview
