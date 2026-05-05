terraform {
  required_version = ">= 1.5.0"

  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 4.4"
    }
    azapi = {
      source  = "azure/azapi"
      version = "~> 2.0"
    }
  }

  # Remote state in the existing storage account.
  # Before first use: create the 'tfstate' container in azreviewcheckapi01.
  #   az storage container create --name tfstate \
  #     --account-name azreviewcheckapi01 --auth-mode login
  backend "azurerm" {
    resource_group_name  = "Azure-Review-Checklists-RG"
    storage_account_name = "azreviewcheckapi01"
    container_name       = "tfstate"
    key                  = "arb.terraform.tfstate"
    subscription_id      = "f609eb5b-df3e-4fab-9a1b-9a8fea2f157f"
  }
}

provider "azurerm" {
  features {
    key_vault {
      purge_soft_delete_on_destroy    = false
      recover_soft_deleted_key_vaults = true
    }
  }
  subscription_id = var.subscription_id
}

provider "azapi" {
  subscription_id = var.subscription_id
}
