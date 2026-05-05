# ============================================================================
# Computer Vision — arb-vision-service
# S1 tier; used as OCR fallback in the Document Intelligence pipeline.
# ============================================================================

resource "azurerm_cognitive_account" "vision" {
  name                = var.vision_service_name
  resource_group_name = var.resource_group_name
  location            = var.location
  kind                = "ComputerVision"
  sku_name            = "S1"

  public_network_access_enabled = true

  network_acls {
    default_action = "Allow"
  }

  tags = var.tags
}

# ============================================================================
# Document Intelligence — arb-document-intelligence  (primary)
# ============================================================================

resource "azurerm_cognitive_account" "doc_intelligence" {
  name                = var.doc_intelligence_name
  resource_group_name = var.resource_group_name
  location            = var.location
  kind                = "FormRecognizer"
  sku_name            = "S0"

  public_network_access_enabled = true

  tags = var.tags
}

# ============================================================================
# Document Intelligence — arb-doc-intelligence  (legacy / retain for DR)
# Two instances were created in the portal. Both are kept here for parity;
# review whether the legacy instance can be decommissioned.
# ============================================================================

resource "azurerm_cognitive_account" "doc_intelligence_legacy" {
  name                = var.doc_intelligence_legacy_name
  resource_group_name = var.resource_group_name
  location            = var.location
  kind                = "FormRecognizer"
  sku_name            = "S0"

  public_network_access_enabled = true

  tags = var.tags
}

# ============================================================================
# Azure OpenAI — azreviewchecklistsopenaicu01
# Used by the Foundry agent for ARB review analysis.
# ============================================================================

resource "azurerm_cognitive_account" "openai" {
  name                = var.openai_account_name
  resource_group_name = var.resource_group_name
  location            = var.location
  kind                = "OpenAI"
  sku_name            = "S0"

  public_network_access_enabled = true

  tags = var.tags
}
