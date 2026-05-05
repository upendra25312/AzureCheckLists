# ============================================================================
# Key Vault — required by AI Foundry Hub
# If a Key Vault already exists with a different name, update key_vault_name
# in terraform.tfvars and adjust the import block in imports.tf accordingly.
# ============================================================================

resource "azurerm_key_vault" "main" {
  name                = var.key_vault_name
  resource_group_name = var.resource_group_name
  location            = var.location
  tenant_id           = data.azurerm_client_config.current.tenant_id
  sku_name            = "standard"

  rbac_authorization_enabled  = true
  soft_delete_retention_days  = 7
  purge_protection_enabled    = false

  tags = var.tags
}

data "azurerm_client_config" "current" {}

# ============================================================================
# Azure AI Foundry Hub — upend-mnkmx38y-swedencentral   (Sweden Central)
# Hub provides shared infrastructure (storage, key vault) for Foundry projects.
# ============================================================================

resource "azurerm_ai_foundry" "hub" {
  name                = var.foundry_hub_name
  resource_group_name = var.resource_group_name
  location            = var.foundry_location
  storage_account_id  = azurerm_storage_account.main.id
  key_vault_id        = azurerm_key_vault.main.id

  identity {
    type = "SystemAssigned"
  }

  tags = var.tags
}

# ============================================================================
# Azure AI Foundry Project — azure-review-checklists-admin
# Connected to the hub; contains the ARB review agent configuration.
# ============================================================================

resource "azurerm_ai_foundry_project" "admin" {
  name               = var.foundry_project_name
  location           = var.foundry_location
  ai_services_hub_id = azurerm_ai_foundry.hub.id

  identity {
    type = "SystemAssigned"
  }

  tags = var.tags
}
