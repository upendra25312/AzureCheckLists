# ============================================================================
# Log Analytics Workspace
# Required for workspace-based Application Insights (modern best practice).
# If the existing App Insights is classic, it will be migrated on import.
# ============================================================================

resource "azurerm_log_analytics_workspace" "main" {
  name                = "${var.app_name}-logs"
  resource_group_name = var.resource_group_name
  location            = var.location
  sku                 = "PerGB2018"
  retention_in_days   = 30

  tags = var.tags
}

# ============================================================================
# Application Insights — azure-review-checklists-api
# ============================================================================

resource "azurerm_application_insights" "main" {
  name                = var.function_app_name
  resource_group_name = var.resource_group_name
  location            = var.location
  workspace_id        = azurerm_log_analytics_workspace.main.id
  application_type    = "web"

  tags = var.tags
}

# ============================================================================
# Action Group — Application Insights Smart Detection
# Auto-created by App Insights; imported here to bring under Terraform control.
# ============================================================================

resource "azurerm_monitor_action_group" "smart_detection" {
  name                = "Application Insights Smart Detection"
  resource_group_name = var.resource_group_name
  short_name          = "SmartDetect"
  enabled             = true

  tags = var.tags
}

# ============================================================================
# Smart Detector Alert Rule — Failure Anomalies
# ============================================================================

resource "azurerm_monitor_smart_detector_alert_rule" "failure_anomalies" {
  name                = "Failure Anomalies - ${var.function_app_name}"
  resource_group_name = var.resource_group_name
  severity            = "Sev3"
  frequency           = "PT1M"
  detector_type       = "FailureAnomaliesDetector"
  scope_resource_ids  = [azurerm_application_insights.main.id]

  action_group {
    ids = [azurerm_monitor_action_group.smart_detection.id]
  }

  tags = var.tags
}
