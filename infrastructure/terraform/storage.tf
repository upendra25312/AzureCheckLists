# ============================================================================
# Storage Account — azreviewcheckapi01
# ============================================================================

resource "azurerm_storage_account" "main" {
  name                     = var.storage_account_name
  resource_group_name      = var.resource_group_name
  location                 = var.location
  account_tier             = "Standard"
  account_replication_type = "LRS"
  account_kind             = "StorageV2"
  access_tier              = "Hot"
  min_tls_version          = "TLS1_2"
  https_traffic_only_enabled      = true
  allow_nested_items_to_be_public = false

  blob_properties {
    delete_retention_policy {
      days = 7
    }
  }

  tags = var.tags
}

# ── Blob Containers ───────────────────────────────────────────────────────────

resource "azurerm_storage_container" "input" {
  name                  = var.input_container_name
  storage_account_id    = azurerm_storage_account.main.id
  container_access_type = "private"
}

resource "azurerm_storage_container" "output" {
  name                  = var.output_container_name
  storage_account_id    = azurerm_storage_account.main.id
  container_access_type = "private"
}

# ── STRIDE REC-02: Immutability policy on export container ────────────────────
#
# Time-based WORM prevents generated review exports from being modified or
# deleted during the retention window. Policy is left UNLOCKED so it can be
# adjusted post-deploy. To permanently lock (irreversible):
#   az storage container immutability-policy lock \
#     --account-name azreviewcheckapi01 --container-name arb-outputfiles \
#     --etag <current-etag>

resource "azapi_resource" "output_immutability_policy" {
  type      = "Microsoft.Storage/storageAccounts/blobServices/containers/immutabilityPolicies@2023-01-01"
  name      = "default"
  parent_id = azurerm_storage_container.output.id

  body = {
    properties = {
      immutabilityPeriodSinceCreationInDays = var.export_immutability_days
      allowProtectedAppendWrites            = false
    }
  }

  depends_on = [azurerm_storage_container.output]
}

# ── Table Storage ─────────────────────────────────────────────────────────────

resource "azurerm_storage_table" "reviews" {
  name                 = "arbreviews"
  storage_account_name = azurerm_storage_account.main.name
}

resource "azurerm_storage_table" "exports" {
  name                 = "arbexports"
  storage_account_name = azurerm_storage_account.main.name
}

# ── Blob Lifecycle — auto-delete uploaded input files after 7 days ─────────────

resource "azurerm_storage_management_policy" "main" {
  storage_account_id = azurerm_storage_account.main.id

  rule {
    name    = "delete-input-files-after-7-days"
    enabled = true

    filters {
      prefix_match = ["${var.input_container_name}/"]
      blob_types   = ["blockBlob"]
    }

    actions {
      base_blob {
        delete_after_days_since_modification_greater_than = 7
      }
    }
  }
}
