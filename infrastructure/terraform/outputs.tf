output "function_app_name" {
  value       = azurerm_linux_function_app.api.name
  description = "Function App name (used in GitHub Actions deploy workflow)"
}

output "function_app_principal_id" {
  value       = azurerm_linux_function_app.api.identity[0].principal_id
  description = "Managed identity principal ID of the Function App"
}

output "storage_account_name" {
  value       = azurerm_storage_account.main.name
  description = "Storage account name"
}

output "storage_account_id" {
  value       = azurerm_storage_account.main.id
  description = "Storage account resource ID"
}

output "search_service_endpoint" {
  value       = "https://${azurerm_search_service.main.name}.search.windows.net"
  description = "Azure AI Search endpoint URL"
}

output "search_service_primary_key" {
  value       = azurerm_search_service.main.primary_key
  sensitive   = true
  description = "Azure AI Search primary admin key"
}

output "app_insights_instrumentation_key" {
  value       = azurerm_application_insights.main.instrumentation_key
  sensitive   = true
  description = "Application Insights instrumentation key"
}

output "app_insights_connection_string" {
  value       = azurerm_application_insights.main.connection_string
  sensitive   = true
  description = "Application Insights connection string"
}

output "static_web_app_hostname" {
  value       = azurerm_static_web_app.frontend.default_host_name
  description = "Static Web App default hostname"
}

output "key_vault_uri" {
  value       = azurerm_key_vault.main.vault_uri
  description = "Key Vault URI"
}

output "foundry_hub_id" {
  value       = azurerm_ai_foundry.hub.id
  description = "AI Foundry Hub resource ID"
}

output "openai_endpoint" {
  value       = azurerm_cognitive_account.openai.endpoint
  description = "Azure OpenAI endpoint"
}

output "vision_endpoint" {
  value       = azurerm_cognitive_account.vision.endpoint
  description = "Computer Vision endpoint"
}
