# ============================================================================
# App Service Plan — ASP-AzureReviewChecklistsRG-70d1
# Consumption (Y1/Dynamic) Linux plan for the Function App
# ============================================================================

resource "azurerm_service_plan" "main" {
  name                = var.app_service_plan_name
  resource_group_name = var.resource_group_name
  location            = var.location
  os_type             = "Linux"
  sku_name            = "Y1"

  tags = var.tags
}

# ============================================================================
# Function App — azure-review-checklists-api
# Node.js 20 LTS, Linux Consumption, system-assigned managed identity
# ============================================================================

resource "azurerm_linux_function_app" "api" {
  name                       = var.function_app_name
  resource_group_name        = var.resource_group_name
  location                   = var.location
  service_plan_id            = azurerm_service_plan.main.id
  storage_account_name       = azurerm_storage_account.main.name
  storage_account_access_key = azurerm_storage_account.main.primary_access_key

  identity {
    type = "SystemAssigned"
  }

  site_config {
    application_stack {
      node_version = "20"
    }

    http2_enabled = true

    cors {
      allowed_origins     = ["*"]
      support_credentials = false
    }

    application_insights_key               = azurerm_application_insights.main.instrumentation_key
    application_insights_connection_string = azurerm_application_insights.main.connection_string
  }

  app_settings = {
    FUNCTIONS_EXTENSION_VERSION = "~4"
    FUNCTIONS_WORKER_RUNTIME    = "node"
    WEBSITE_NODE_DEFAULT_VERSION = "~20"
    WEBSITES_ENABLE_APP_SERVICE_STORAGE = "false"
    Node_ENV = var.environment

    AZURE_STORAGE_CONNECTION_STRING = azurerm_storage_account.main.primary_connection_string
    TABLE_STORAGE_CONNECTION_STRING = azurerm_storage_account.main.primary_connection_string

    ARB_INPUT_CONTAINER_NAME  = var.input_container_name
    ARB_OUTPUT_CONTAINER_NAME = var.output_container_name

    AZURE_SEARCH_ENDPOINT   = "https://${var.search_service_name}.search.windows.net"
    AZURE_SEARCH_INDEX_NAME = "arb-documents"
    AZURE_SEARCH_KEY        = azurerm_search_service.main.primary_key

    AZURE_VISION_ENDPOINT = azurerm_cognitive_account.vision.endpoint
    AZURE_VISION_KEY      = azurerm_cognitive_account.vision.primary_access_key

    APPINSIGHTS_INSTRUMENTATIONKEY        = azurerm_application_insights.main.instrumentation_key
    APPLICATIONINSIGHTS_CONNECTION_STRING = azurerm_application_insights.main.connection_string
  }

  tags = var.tags
}

# ── RBAC: Function App managed identity → Storage (Blob + Table) ──────────────

resource "azurerm_role_assignment" "func_blob_contributor" {
  scope                = azurerm_storage_account.main.id
  role_definition_name = "Storage Blob Data Contributor"
  principal_id         = azurerm_linux_function_app.api.identity[0].principal_id
}

resource "azurerm_role_assignment" "func_table_contributor" {
  scope                = azurerm_storage_account.main.id
  role_definition_name = "Storage Table Data Contributor"
  principal_id         = azurerm_linux_function_app.api.identity[0].principal_id
}

resource "azurerm_role_assignment" "func_search_contributor" {
  scope                = azurerm_search_service.main.id
  role_definition_name = "Search Index Data Contributor"
  principal_id         = azurerm_linux_function_app.api.identity[0].principal_id
}

resource "azurerm_role_assignment" "func_vision_user" {
  scope                = azurerm_cognitive_account.vision.id
  role_definition_name = "Cognitive Services User"
  principal_id         = azurerm_linux_function_app.api.identity[0].principal_id
}
