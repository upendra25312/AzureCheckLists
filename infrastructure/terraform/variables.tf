variable "subscription_id" {
  description = "Azure subscription ID"
  type        = string
  default     = "f609eb5b-df3e-4fab-9a1b-9a8fea2f157f"
}

variable "resource_group_name" {
  description = "Name of the primary resource group"
  type        = string
  default     = "Azure-Review-Checklists-RG"
}

variable "location" {
  description = "Primary Azure region for all resources"
  type        = string
  default     = "centralus"
}

variable "foundry_location" {
  description = "Region for Azure AI Foundry Hub and Project (must support Foundry)"
  type        = string
  default     = "swedencentral"
}

variable "environment" {
  description = "Environment tag applied to all resources"
  type        = string
  default     = "prod"
}

variable "app_name" {
  description = "Short application identifier used in resource names"
  type        = string
  default     = "arb"
}

# ── Storage ──────────────────────────────────────────────────────────────────

variable "storage_account_name" {
  description = "Name of the existing storage account"
  type        = string
  default     = "azreviewcheckapi01"
}

variable "input_container_name" {
  description = "Blob container for uploaded architecture documents"
  type        = string
  default     = "arb-inputfiles"
}

variable "output_container_name" {
  description = "Blob container for generated review exports (WORM-protected, STRIDE REC-02)"
  type        = string
  default     = "arb-outputfiles"
}

# Days export blobs are immutably retained before deletion is allowed.
# STRIDE REC-02: prevents tampering with generated audit artifacts.
variable "export_immutability_days" {
  description = "Immutability retention period (days) for the export blob container"
  type        = number
  default     = 30
}

# ── Compute ───────────────────────────────────────────────────────────────────

variable "function_app_name" {
  description = "Name of the Azure Function App"
  type        = string
  default     = "azure-review-checklists-api"
}

variable "app_service_plan_name" {
  description = "Name of the App Service Plan (Consumption)"
  type        = string
  default     = "ASP-AzureReviewChecklistsRG-70d1"
}

# ── Search ────────────────────────────────────────────────────────────────────

variable "search_service_name" {
  description = "Name of the Azure AI Search service"
  type        = string
  default     = "arb-review-search"
}

# ── Cognitive Services ────────────────────────────────────────────────────────

variable "vision_service_name" {
  description = "Name of the Computer Vision cognitive account"
  type        = string
  default     = "arb-vision-service"
}

variable "doc_intelligence_name" {
  description = "Name of the primary Document Intelligence account"
  type        = string
  default     = "arb-document-intelligence"
}

variable "doc_intelligence_legacy_name" {
  description = "Name of the legacy Document Intelligence account (arb-doc-intelligence)"
  type        = string
  default     = "arb-doc-intelligence"
}

variable "openai_account_name" {
  description = "Name of the Azure OpenAI cognitive account"
  type        = string
  default     = "azreviewchecklistsopenaicu01"
}

# ── AI Foundry ────────────────────────────────────────────────────────────────

variable "foundry_hub_name" {
  description = "Name of the Azure AI Foundry Hub"
  type        = string
  default     = "upend-mnkmx38y-swedencentral"
}

variable "foundry_project_name" {
  description = "Name of the Azure AI Foundry Project"
  type        = string
  default     = "azure-review-checklists-admin"
}

variable "key_vault_name" {
  description = "Name of the Key Vault used by AI Foundry Hub"
  type        = string
  default     = "arb-kv-checklists"
}

# ── Frontend ──────────────────────────────────────────────────────────────────

variable "static_web_app_name" {
  description = "Name of the Azure Static Web App"
  type        = string
  default     = "azure-review-checklists"
}

# ── Tags ──────────────────────────────────────────────────────────────────────

variable "tags" {
  description = "Tags applied to all resources"
  type        = map(string)
  default = {
    environment = "prod"
    application = "AzureReviewAssistant"
    owner       = "CloudArchitectureTeam"
    managed_by  = "terraform"
  }
}
