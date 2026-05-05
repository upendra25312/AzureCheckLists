# ============================================================================
# Azure Review Assistant — Terraform Root
#
# All resources in this configuration correspond to manually-deployed Azure
# resources in subscription f609eb5b-df3e-4fab-9a1b-9a8fea2f157f.
# Import blocks in imports.tf bring existing state under Terraform management.
#
# First-time workflow:
#   1. terraform init
#   2. terraform plan -out=tfplan      # review what will be imported/changed
#   3. terraform apply tfplan
# ============================================================================

data "azurerm_resource_group" "main" {
  name = var.resource_group_name
}

# Shared local value for the RG ID (used in import blocks)
locals {
  rg_id = data.azurerm_resource_group.main.id
}
