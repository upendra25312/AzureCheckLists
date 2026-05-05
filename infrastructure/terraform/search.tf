# ============================================================================
# Azure AI Search — arb-review-search
# Free tier (F — 50 MB index, 3 indexes). Upgrade trigger documented in PDCA.
# ============================================================================

resource "azurerm_search_service" "main" {
  name                = var.search_service_name
  resource_group_name = var.resource_group_name
  location            = var.location
  sku                 = "free"
  replica_count       = 1
  partition_count     = 1
  hosting_mode        = "default"
  public_network_access_enabled = true

  tags = var.tags
}

# ── Search Index — arb-documents ──────────────────────────────────────────────
# Defined via azapi because azurerm does not expose search index management.

resource "azapi_resource" "search_index" {
  type      = "Microsoft.Search/searchServices/indexes@2023-11-01"
  name      = "arb-documents"
  parent_id = azurerm_search_service.main.id

  body = {
    properties = {
      fields = [
        { name = "id",              type = "Edm.String",  key = true,  searchable = false, filterable = false, sortable = false, facetable = false, retrievable = true },
        { name = "reviewId",        type = "Edm.String",  key = false, searchable = false, filterable = true,  sortable = false, facetable = true,  retrievable = true },
        { name = "fileId",          type = "Edm.String",  key = false, searchable = false, filterable = true,  sortable = false, facetable = false, retrievable = true },
        { name = "fileName",        type = "Edm.String",  key = false, searchable = true,  filterable = false, sortable = false, facetable = false, retrievable = true },
        { name = "logicalCategory", type = "Edm.String",  key = false, searchable = false, filterable = true,  sortable = false, facetable = true,  retrievable = true },
        { name = "chunkIndex",      type = "Edm.Int32",   key = false, searchable = false, filterable = false, sortable = true,  facetable = false, retrievable = true },
        { name = "content",         type = "Edm.String",  key = false, searchable = true,  filterable = false, sortable = false, facetable = false, retrievable = true }
      ]
    }
  }

  depends_on = [azurerm_search_service.main]
}
