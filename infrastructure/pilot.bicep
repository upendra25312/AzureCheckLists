// =============================================================================
// Azure Review Assistant — Pilot Environment
// =============================================================================
// Estimated monthly cost breakdown (centralus, low-volume pilot):
//
//   Static Web App  (Standard)          ~  9.00 USD/month
//   Document Intelligence (S0, pay-per-use) ~  2.00 USD/month (1 000 pages)
//   Computer Vision (S1, pay-per-use)   ~  1.50 USD/month (1 000 calls)
//   Storage Account (Standard_LRS, hot) ~  1.50 USD/month (50 GB + ops)
//   Functions (Consumption plan)        ~  0.50 USD/month (< 1 M executions)
//   Functions dedicated storage acct    ~  0.50 USD/month (minimal)
//   Log Analytics Workspace (PerGB2018) ~  2.50 USD/month (< 1 GB/day)
//   Application Insights (linked)       ~  0.00 USD/month (first 5 GB free)
//   Key Vault (Standard)                ~  0.05 USD/month (< 10 k ops)
//                                       ─────────────────
//   Estimated total                     ~ 18.05 USD/month
//
// NOTE: Application Insights daily data cap cannot be set via Bicep.
// After deployment, navigate to Application Insights > Usage and estimated
// costs > Daily cap and set a limit (e.g. 0.1 GB/day) to prevent runaway
// ingestion charges.
// =============================================================================

metadata description = 'Azure Review Assistant — Pilot Environment IaC'
metadata author      = 'Cloud Architecture Team'

// =============================================================================
// Parameters
// =============================================================================

@description('Short name identifying the deployment environment (e.g. pilot, dev, prod).')
@allowed([
  'pilot'
  'dev'
  'test'
  'prod'
])
param environmentName string = 'pilot'

@description('Primary Azure region for all resources.')
param location string = 'centralus'

@description('Base application name used to derive all resource names.')
@minLength(3)
@maxLength(24)
param appName string = 'arb-review-assistant'

// =============================================================================
// Variables
// =============================================================================

// Resource name helpers — kept short to stay within Azure naming limits.
// Storage account names must be 3-24 chars, lowercase, alphanumeric only.
var shortBase       = replace(replace('${appName}${environmentName}', '-', ''), '_', '')
var storAcctRaw     = take(toLower(shortBase), 20)
var storAcctSuffix  = take(uniqueString(resourceGroup().id), 4)
// Main storage account (arb-reviews blobs + lifecycle)
var mainStorageName = '${storAcctRaw}${storAcctSuffix}'
// Dedicated Functions storage account
var fnStorAcctRaw   = take(toLower('fn${shortBase}'), 20)
var fnStorageName   = '${fnStorAcctRaw}${storAcctSuffix}'

var tags = {
  environment: environmentName
  project    : 'AzureReviewAssistant'
  managedBy  : 'Bicep'
}

// =============================================================================
// 1. Log Analytics Workspace
// =============================================================================

@description('Log Analytics Workspace for centralised diagnostics.')
resource logAnalyticsWorkspace 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name    : '${appName}-${environmentName}-logs'
  location: location
  tags    : tags
  properties: {
    sku: {
      name: 'PerGB2018'
    }
    retentionInDays            : 30
    publicNetworkAccessForQuery: 'Enabled'
    publicNetworkAccessForIngestion: 'Enabled'
  }
}

// =============================================================================
// 2. Application Insights
// =============================================================================

@description('Application Insights instance wired to the Log Analytics Workspace.')
resource appInsights 'Microsoft.Insights/components@2020-02-02' = {
  name      : '${appName}-${environmentName}-ai'
  location  : location
  tags      : tags
  kind      : 'web'
  properties: {
    Application_Type              : 'web'
    WorkspaceResourceId           : logAnalyticsWorkspace.id
    IngestionMode                 : 'LogAnalytics'
    publicNetworkAccessForIngestion: 'Enabled'
    publicNetworkAccessForQuery   : 'Enabled'
    // Daily data cap: NOT configurable via Bicep.
    // Set it manually in the portal: App Insights > Usage and estimated costs
    // > Daily cap > Set daily cap to 0.1 GB/day for the pilot environment.
  }
}

// =============================================================================
// 3. Key Vault
// =============================================================================

@description('Key Vault for secret management. Soft-delete enabled with 7-day retention.')
resource keyVault 'Microsoft.KeyVault/vaults@2023-07-01' = {
  name    : '${appName}-${environmentName}-kv'
  location: location
  tags    : tags
  properties: {
    tenantId: subscription().tenantId
    sku: {
      family: 'A'
      name  : 'standard'
    }
    accessPolicies          : []
    enableRbacAuthorization : true
    enableSoftDelete        : true
    softDeleteRetentionInDays: 7
    // Purge protection intentionally disabled for pilot so vaults can be
    // removed quickly. Enable for production deployments.
    enablePurgeProtection   : false
  }
}

// =============================================================================
// 4. Main Storage Account (arb-reviews container + lifecycle policy)
// =============================================================================

@description('Primary storage account for ARB review documents and exports.')
resource mainStorageAccount 'Microsoft.Storage/storageAccounts@2023-01-01' = {
  name    : mainStorageName
  location: location
  tags    : tags
  kind    : 'StorageV2'
  sku     : {
    name: 'Standard_LRS'
  }
  properties: {
    accessTier             : 'Hot'
    minimumTlsVersion      : 'TLS1_2'
    supportsHttpsTrafficOnly: true
    allowBlobPublicAccess  : false
  }
}

// Blob service (parent for containers and lifecycle policy)
resource mainBlobService 'Microsoft.Storage/storageAccounts/blobServices@2023-01-01' = {
  parent: mainStorageAccount
  name  : 'default'
  properties: {
    deleteRetentionPolicy: {
      enabled: false
    }
  }
}

// arb-reviews container
resource arbReviewsContainer 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-01-01' = {
  parent    : mainBlobService
  name      : 'arb-reviews'
  properties: {
    publicAccess: 'None'
  }
}

// Lifecycle management policy: delete blobs in arb-reviews after 7 days.
resource lifecyclePolicy 'Microsoft.Storage/storageAccounts/managementPolicies@2023-01-01' = {
  parent: mainStorageAccount
  name  : 'default'
  properties: {
    policy: {
      rules: [
        {
          name      : 'delete-arb-reviews-after-7-days'
          enabled   : true
          type      : 'Lifecycle'
          definition: {
            filters: {
              // Scope the rule to the arb-reviews container only.
              prefixMatch: [
                'arb-reviews/'
              ]
              blobTypes: [
                'blockBlob'
              ]
            }
            actions: {
              baseBlob: {
                delete: {
                  daysAfterModificationGreaterThan: 7
                }
              }
              // Also clean up snapshots after the same window.
              snapshot: {
                delete: {
                  daysAfterCreationGreaterThan: 7
                }
              }
            }
          }
        }
      ]
    }
  }
  dependsOn: [
    arbReviewsContainer
  ]
}

// =============================================================================
// 5. Dedicated Functions Storage Account
// =============================================================================

@description('Dedicated storage account for Azure Functions runtime state.')
resource fnStorageAccount 'Microsoft.Storage/storageAccounts@2023-01-01' = {
  name    : fnStorageName
  location: location
  tags    : tags
  kind    : 'StorageV2'
  sku     : {
    name: 'Standard_LRS'
  }
  properties: {
    accessTier             : 'Hot'
    minimumTlsVersion      : 'TLS1_2'
    supportsHttpsTrafficOnly: true
    allowBlobPublicAccess  : false
  }
}

// =============================================================================
// 6. Azure Functions — Consumption Plan + Function App
// =============================================================================

@description('Consumption plan (Serverless) for the Azure Functions host.')
resource consumptionPlan 'Microsoft.Web/serverfarms@2023-01-01' = {
  name    : '${appName}-${environmentName}-plan'
  location: location
  tags    : tags
  kind    : 'linux'
  sku     : {
    name: 'Y1'
    tier: 'Dynamic'
  }
  properties: {
    reserved: true  // required for Linux consumption
  }
}

// Helper: Functions storage connection string (referenced multiple times below).
var fnStorConnStr = 'DefaultEndpointsProtocol=https;AccountName=${fnStorageAccount.name};AccountKey=${fnStorageAccount.listKeys().keys[0].value};EndpointSuffix=${environment().suffixes.storage}'

@description('Azure Functions App running on Node 20 (Consumption plan).')
resource functionApp 'Microsoft.Web/sites@2023-01-01' = {
  name    : '${appName}-${environmentName}-func'
  location: location
  tags    : tags
  kind    : 'functionapp,linux'
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    serverFarmId: consumptionPlan.id
    httpsOnly   : true
    siteConfig  : {
      // Node 20 LTS on Linux consumption
      linuxFxVersion: 'node|20'
      http20Enabled : true
      appSettings: [
        {
          // Functions runtime storage — uses the DEDICATED functions storage account.
          name : 'AzureWebJobsStorage'
          value: fnStorConnStr
        }
        {
          // Required for Linux consumption plan deployments.
          name : 'WEBSITE_CONTENTAZUREFILECONNECTIONSTRING'
          value: fnStorConnStr
        }
        {
          name : 'WEBSITE_CONTENTSHARE'
          value: '${appName}-${environmentName}-func-content'
        }
        {
          name : 'FUNCTIONS_EXTENSION_VERSION'
          value: '~4'
        }
        {
          name : 'FUNCTIONS_WORKER_RUNTIME'
          value: 'node'
        }
        {
          // Application Insights integration
          name : 'APPLICATIONINSIGHTS_CONNECTION_STRING'
          value: appInsights.properties.ConnectionString
        }
        {
          name : 'ApplicationInsightsAgent_EXTENSION_VERSION'
          value: '~3'
        }
        {
          // Key Vault URI for runtime secret retrieval via managed identity.
          name : 'KEY_VAULT_URI'
          value: keyVault.properties.vaultUri
        }
        {
          // Main storage connection for blob read/write operations.
          name : 'ARB_STORAGE_CONNECTION_STRING'
          value: 'DefaultEndpointsProtocol=https;AccountName=${mainStorageAccount.name};AccountKey=${mainStorageAccount.listKeys().keys[0].value};EndpointSuffix=${environment().suffixes.storage}'
        }
        {
          name : 'ARB_REVIEWS_CONTAINER'
          value: 'arb-reviews'
        }
        {
          name : 'NODE_ENV'
          value: environmentName
        }
      ]
      cors: {
        allowedOrigins: [
          'https://portal.azure.com'
        ]
      }
    }
  }
}

// =============================================================================
// 7. Static Web App (Standard tier)
// =============================================================================

@description('Azure Static Web App hosting the ARB Review Assistant frontend.')
resource staticWebApp 'Microsoft.Web/staticSites@2023-01-01' = {
  name    : '${appName}-${environmentName}-swa'
  location: location
  tags    : tags
  sku     : {
    name: 'Standard'
    tier: 'Standard'
  }
  properties: {
    // Provider is set to 'None' to allow GitHub Actions / ADO pipeline
    // deployment without hard-coding repository credentials in the template.
    provider                  : 'None'
    stagingEnvironmentPolicy  : 'Enabled'
    enterpriseGradeCdnStatus  : 'Disabled'
  }
}

// =============================================================================
// 8. Azure AI Document Intelligence (S0, pay-per-use)
// =============================================================================

@description('Azure AI Document Intelligence for structured document extraction.')
resource documentIntelligence 'Microsoft.CognitiveServices/accounts@2023-05-01' = {
  name    : '${appName}-${environmentName}-di'
  location: location
  tags    : tags
  kind    : 'FormRecognizer'
  sku     : {
    name: 'S0'
  }
  properties: {
    publicNetworkAccess: 'Enabled'
    networkAcls: {
      defaultAction: 'Allow'
    }
    // Disable local auth keys if Managed Identity is preferred; set to false
    // once managed identity RBAC role assignments are in place.
    disableLocalAuth: false
  }
}

// =============================================================================
// 9. Azure Computer Vision (S1)
// =============================================================================

@description('Azure Computer Vision for OCR fallback and image analysis.')
resource computerVision 'Microsoft.CognitiveServices/accounts@2023-05-01' = {
  name    : '${appName}-${environmentName}-cv'
  location: location
  tags    : tags
  kind    : 'ComputerVision'
  sku     : {
    name: 'S1'
  }
  properties: {
    publicNetworkAccess: 'Enabled'
    networkAcls: {
      defaultAction: 'Allow'
    }
    disableLocalAuth: false
  }
}

// =============================================================================
// Outputs
// =============================================================================

@description('Default hostname for the Static Web App (https prefix added).')
output staticWebAppUrl string = 'https://${staticWebApp.properties.defaultHostname}'

@description('Endpoint URL for the Document Intelligence service.')
output documentIntelligenceEndpoint string = documentIntelligence.properties.endpoint

@description('Endpoint URL for the Computer Vision service.')
output computerVisionEndpoint string = computerVision.properties.endpoint

@description('Name of the main storage account (holds arb-reviews container).')
output storageAccountName string = mainStorageAccount.name

@description('Name of the Azure Functions App.')
output functionAppName string = functionApp.name

@description('Application Insights connection string (use as APPLICATIONINSIGHTS_CONNECTION_STRING).')
output appInsightsConnectionString string = appInsights.properties.ConnectionString

@description('Name of the Key Vault.')
output keyVaultName string = keyVault.name

@description('URI of the Key Vault (for managed-identity secret retrieval).')
output keyVaultUri string = keyVault.properties.vaultUri

@description('System-assigned managed identity principal ID of the Function App.')
output functionAppPrincipalId string = functionApp.identity.principalId

@description('Log Analytics Workspace resource ID.')
output logAnalyticsWorkspaceId string = logAnalyticsWorkspace.id
