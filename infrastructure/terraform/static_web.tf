# ============================================================================
# Static Web App — azure-review-checklists
# Free tier; hosts the Next.js frontend deployed via GitHub Actions.
# CI/CD token is managed outside Terraform (injected by the SWA workflow).
# ============================================================================

resource "azurerm_static_web_app" "frontend" {
  name                = var.static_web_app_name
  resource_group_name = var.resource_group_name
  location            = var.location
  sku_tier            = "Free"
  sku_size            = "Free"

  tags = var.tags
}
