# ==============================================================================
# Network Security Groups - NexusGames Platform
# ==============================================================================
# Defense-in-depth network security with zero-trust principles
# Default deny all inbound, explicit allow rules for required traffic only
# ==============================================================================

# ------------------------------------------------------------------------------
# Public Load Balancer NSG - Kong Ingress Gateway
# ------------------------------------------------------------------------------

resource "azurerm_network_security_group" "public_lb" {
  count               = var.is_production ? 1 : 0
  name                = "${var.project_name}-${var.environment}-public-lb-nsg"
  location            = var.location
  resource_group_name = var.resource_group_name

  tags = merge(
    var.tags,
    {
      Name        = "${var.project_name}-${var.environment}-public-lb-nsg"
      Environment = var.environment
      ManagedBy   = "Terraform"
      Purpose     = "Public Load Balancer Security"
    }
  )
}

# Allow HTTPS from internet or specific IP ranges
resource "azurerm_network_security_rule" "public_lb_https" {
  count                       = var.is_production ? 1 : 0
  name                        = "AllowHttpsInbound"
  priority                    = 100
  direction                   = "Inbound"
  access                      = "Allow"
  protocol                    = "Tcp"
  source_port_range           = "*"
  destination_port_range      = "443"
  source_address_prefix       = length(var.allowed_source_ip_ranges) > 0 ? null : "Internet"
  source_address_prefixes     = length(var.allowed_source_ip_ranges) > 0 ? var.allowed_source_ip_ranges : null
  destination_address_prefix  = var.public_lb_subnet_cidr
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.public_lb[0].name
}

# Allow HTTP from internet (will redirect to HTTPS via Kong)
resource "azurerm_network_security_rule" "public_lb_http" {
  count                       = var.is_production ? 1 : 0
  name                        = "AllowHttpInbound"
  priority                    = 110
  direction                   = "Inbound"
  access                      = "Allow"
  protocol                    = "Tcp"
  source_port_range           = "*"
  destination_port_range      = "80"
  source_address_prefix       = length(var.allowed_source_ip_ranges) > 0 ? null : "Internet"
  source_address_prefixes     = length(var.allowed_source_ip_ranges) > 0 ? var.allowed_source_ip_ranges : null
  destination_address_prefix  = var.public_lb_subnet_cidr
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.public_lb[0].name
}

# Allow health probes from Azure Load Balancer
resource "azurerm_network_security_rule" "public_lb_health" {
  count                       = var.is_production ? 1 : 0
  name                        = "AllowAzureLoadBalancerInbound"
  priority                    = 120
  direction                   = "Inbound"
  access                      = "Allow"
  protocol                    = "*"
  source_port_range           = "*"
  destination_port_range      = "*"
  source_address_prefix       = "AzureLoadBalancer"
  destination_address_prefix  = "*"
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.public_lb[0].name
}

# Deny all other inbound traffic
resource "azurerm_network_security_rule" "public_lb_deny_all" {
  count                       = var.is_production ? 1 : 0
  name                        = "DenyAllInbound"
  priority                    = 4096
  direction                   = "Inbound"
  access                      = "Deny"
  protocol                    = "*"
  source_port_range           = "*"
  destination_port_range      = "*"
  source_address_prefix       = "*"
  destination_address_prefix  = "*"
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.public_lb[0].name
}

# ------------------------------------------------------------------------------
# AKS Subnet NSG - Kubernetes Cluster
# ------------------------------------------------------------------------------

resource "azurerm_network_security_group" "aks" {
  name                = "${var.project_name}-${var.environment}-aks-nsg"
  location            = var.location
  resource_group_name = var.resource_group_name

  tags = merge(
    var.tags,
    {
      Name        = "${var.project_name}-${var.environment}-aks-nsg"
      Environment = var.environment
      ManagedBy   = "Terraform"
      Purpose     = "AKS Cluster Security"
    }
  )
}

# Allow inbound from public LB subnet to AKS (Kong to services)
resource "azurerm_network_security_rule" "aks_from_lb" {
  count                       = var.is_production ? 1 : 0
  name                        = "AllowPublicLBToAKS"
  priority                    = 100
  direction                   = "Inbound"
  access                      = "Allow"
  protocol                    = "Tcp"
  source_port_range           = "*"
  destination_port_ranges     = ["80", "443", "8000-8443"]
  source_address_prefix       = var.public_lb_subnet_cidr
  destination_address_prefix  = var.aks_subnet_cidr
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.aks.name
}

# Allow inbound PostgreSQL from database subnet
resource "azurerm_network_security_rule" "aks_postgres" {
  count                       = var.is_production ? 1 : 0
  name                        = "AllowPostgreSQLFromDatabase"
  priority                    = 110
  direction                   = "Inbound"
  access                      = "Allow"
  protocol                    = "Tcp"
  source_port_range           = "*"
  destination_port_range      = "5432"
  source_address_prefix       = var.database_subnet_cidr
  destination_address_prefix  = var.aks_subnet_cidr
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.aks.name
}

# Allow internal AKS traffic (pod-to-pod, node-to-node)
resource "azurerm_network_security_rule" "aks_internal" {
  name                        = "AllowAKSInternalTraffic"
  priority                    = 120
  direction                   = "Inbound"
  access                      = "Allow"
  protocol                    = "*"
  source_port_range           = "*"
  destination_port_range      = "*"
  source_address_prefix       = var.aks_subnet_cidr
  destination_address_prefix  = var.aks_subnet_cidr
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.aks.name
}

# Allow Redis traffic within AKS subnet (port 6379)
resource "azurerm_network_security_rule" "aks_redis" {
  name                        = "AllowRedisInbound"
  priority                    = 130
  direction                   = "Inbound"
  access                      = "Allow"
  protocol                    = "Tcp"
  source_port_range           = "*"
  destination_port_range      = "6379"
  source_address_prefix       = var.aks_subnet_cidr
  destination_address_prefix  = var.aks_subnet_cidr
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.aks.name
}

# Allow Kafka traffic within AKS subnet (ports 9092, 9093)
resource "azurerm_network_security_rule" "aks_kafka" {
  name                        = "AllowKafkaInbound"
  priority                    = 140
  direction                   = "Inbound"
  access                      = "Allow"
  protocol                    = "Tcp"
  source_port_range           = "*"
  destination_port_ranges     = ["9092", "9093"]
  source_address_prefix       = var.aks_subnet_cidr
  destination_address_prefix  = var.aks_subnet_cidr
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.aks.name
}

# Allow SSH from Internet for jumpbox access
resource "azurerm_network_security_rule" "aks_ssh_from_internet" {
  count                       = var.enable_jumpbox_ssh ? 1 : 0
  name                        = "AllowSSHFromInternet"
  priority                    = 105
  direction                   = "Inbound"
  access                      = "Allow"
  protocol                    = "Tcp"
  source_port_range           = "*"
  destination_port_range      = "22"
  source_address_prefix       = "Internet"
  destination_address_prefix  = var.aks_subnet_cidr
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.aks.name
}

# Allow SSH from Bastion subnet for troubleshooting
resource "azurerm_network_security_rule" "aks_ssh_from_bastion" {
  count                       = var.is_production ? 1 : 0
  name                        = "AllowSSHFromBastion"
  priority                    = 150
  direction                   = "Inbound"
  access                      = "Allow"
  protocol                    = "Tcp"
  source_port_range           = "*"
  destination_port_range      = "22"
  source_address_prefix       = var.bastion_subnet_cidr
  destination_address_prefix  = var.aks_subnet_cidr
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.aks.name
}

# Allow Azure Load Balancer health probes
resource "azurerm_network_security_rule" "aks_lb_health" {
  name                        = "AllowAzureLoadBalancerInbound"
  priority                    = 160
  direction                   = "Inbound"
  access                      = "Allow"
  protocol                    = "*"
  source_port_range           = "*"
  destination_port_range      = "*"
  source_address_prefix       = "AzureLoadBalancer"
  destination_address_prefix  = "*"
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.aks.name
}

# Deny all other inbound traffic to AKS
resource "azurerm_network_security_rule" "aks_deny_all" {
  name                        = "DenyAllInbound"
  priority                    = 4096
  direction                   = "Inbound"
  access                      = "Deny"
  protocol                    = "*"
  source_port_range           = "*"
  destination_port_range      = "*"
  source_address_prefix       = "*"
  destination_address_prefix  = "*"
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.aks.name
}

# ------------------------------------------------------------------------------
# Database Subnet NSG - PostgreSQL Flexible Server
# ------------------------------------------------------------------------------

resource "azurerm_network_security_group" "database" {
  count               = var.is_production ? 1 : 0
  name                = "${var.project_name}-${var.environment}-database-nsg"
  location            = var.location
  resource_group_name = var.resource_group_name

  tags = merge(
    var.tags,
    {
      Name        = "${var.project_name}-${var.environment}-database-nsg"
      Environment = var.environment
      ManagedBy   = "Terraform"
      Purpose     = "Database Security"
    }
  )
}

# Allow PostgreSQL from AKS subnet only
resource "azurerm_network_security_rule" "database_postgres_from_aks" {
  count                       = var.is_production ? 1 : 0
  name                        = "AllowPostgreSQLFromAKS"
  priority                    = 100
  direction                   = "Inbound"
  access                      = "Allow"
  protocol                    = "Tcp"
  source_port_range           = "*"
  destination_port_range      = "5432"
  source_address_prefix       = var.aks_subnet_cidr
  destination_address_prefix  = var.database_subnet_cidr
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.database[0].name
}

# Allow PostgreSQL from Bastion for admin access
resource "azurerm_network_security_rule" "database_postgres_from_bastion" {
  count                       = var.is_production ? 1 : 0
  name                        = "AllowPostgreSQLFromBastion"
  priority                    = 110
  direction                   = "Inbound"
  access                      = "Allow"
  protocol                    = "Tcp"
  source_port_range           = "*"
  destination_port_range      = "5432"
  source_address_prefix       = var.bastion_subnet_cidr
  destination_address_prefix  = var.database_subnet_cidr
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.database[0].name
}

# Deny all other inbound traffic to database
resource "azurerm_network_security_rule" "database_deny_all" {
  count                       = var.is_production ? 1 : 0
  name                        = "DenyAllInbound"
  priority                    = 4096
  direction                   = "Inbound"
  access                      = "Deny"
  protocol                    = "*"
  source_port_range           = "*"
  destination_port_range      = "*"
  source_address_prefix       = "*"
  destination_address_prefix  = "*"
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.database[0].name
}

# ------------------------------------------------------------------------------
# Private Endpoints NSG
# ------------------------------------------------------------------------------

resource "azurerm_network_security_group" "private_endpoints" {
  count               = var.is_production ? 1 : 0
  name                = "${var.project_name}-${var.environment}-private-endpoints-nsg"
  location            = var.location
  resource_group_name = var.resource_group_name

  tags = merge(
    var.tags,
    {
      Name        = "${var.project_name}-${var.environment}-private-endpoints-nsg"
      Environment = var.environment
      ManagedBy   = "Terraform"
      Purpose     = "Private Endpoints Security"
    }
  )
}

# Allow HTTPS from AKS to private endpoints (ACR, Key Vault, Storage)
resource "azurerm_network_security_rule" "private_endpoints_https_from_aks" {
  count                       = var.is_production ? 1 : 0
  name                        = "AllowHttpsFromAKS"
  priority                    = 100
  direction                   = "Inbound"
  access                      = "Allow"
  protocol                    = "Tcp"
  source_port_range           = "*"
  destination_port_range      = "443"
  source_address_prefix       = var.aks_subnet_cidr
  destination_address_prefix  = var.private_endpoints_subnet_cidr
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.private_endpoints[0].name
}

# Allow HTTPS from Bastion for admin access
resource "azurerm_network_security_rule" "private_endpoints_https_from_bastion" {
  count                       = var.is_production ? 1 : 0
  name                        = "AllowHttpsFromBastion"
  priority                    = 110
  direction                   = "Inbound"
  access                      = "Allow"
  protocol                    = "Tcp"
  source_port_range           = "*"
  destination_port_range      = "443"
  source_address_prefix       = var.bastion_subnet_cidr
  destination_address_prefix  = var.private_endpoints_subnet_cidr
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.private_endpoints[0].name
}

# Deny all other inbound traffic
resource "azurerm_network_security_rule" "private_endpoints_deny_all" {
  count                       = var.is_production ? 1 : 0
  name                        = "DenyAllInbound"
  priority                    = 4096
  direction                   = "Inbound"
  access                      = "Deny"
  protocol                    = "*"
  source_port_range           = "*"
  destination_port_range      = "*"
  source_address_prefix       = "*"
  destination_address_prefix  = "*"
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.private_endpoints[0].name
}

# ------------------------------------------------------------------------------
# Azure Bastion NSG
# ------------------------------------------------------------------------------
# Special rules required by Azure Bastion service
# See: https://learn.microsoft.com/en-us/azure/bastion/bastion-nsg

resource "azurerm_network_security_group" "bastion" {
  count               = var.is_production ? 1 : 0
  name                = "${var.project_name}-${var.environment}-bastion-nsg"
  location            = var.location
  resource_group_name = var.resource_group_name

  tags = merge(
    var.tags,
    {
      Name        = "${var.project_name}-${var.environment}-bastion-nsg"
      Environment = var.environment
      ManagedBy   = "Terraform"
      Purpose     = "Azure Bastion Security"
    }
  )
}

# Allow HTTPS from internet to Bastion (Azure Portal connection)
resource "azurerm_network_security_rule" "bastion_https_inbound" {
  count                       = var.is_production ? 1 : 0
  name                        = "AllowHttpsInbound"
  priority                    = 100
  direction                   = "Inbound"
  access                      = "Allow"
  protocol                    = "Tcp"
  source_port_range           = "*"
  destination_port_range      = "443"
  source_address_prefix       = "Internet"
  destination_address_prefix  = "*"
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.bastion[0].name
}

# Allow Gateway Manager (Azure control plane)
resource "azurerm_network_security_rule" "bastion_gateway_manager" {
  count                       = var.is_production ? 1 : 0
  name                        = "AllowGatewayManagerInbound"
  priority                    = 110
  direction                   = "Inbound"
  access                      = "Allow"
  protocol                    = "Tcp"
  source_port_range           = "*"
  destination_port_range      = "443"
  source_address_prefix       = "GatewayManager"
  destination_address_prefix  = "*"
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.bastion[0].name
}

# Allow Azure Load Balancer health probes
resource "azurerm_network_security_rule" "bastion_lb_health" {
  count                       = var.is_production ? 1 : 0
  name                        = "AllowAzureLoadBalancerInbound"
  priority                    = 120
  direction                   = "Inbound"
  access                      = "Allow"
  protocol                    = "Tcp"
  source_port_range           = "*"
  destination_port_range      = "443"
  source_address_prefix       = "AzureLoadBalancer"
  destination_address_prefix  = "*"
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.bastion[0].name
}

# Allow Bastion communication (data plane)
resource "azurerm_network_security_rule" "bastion_data_plane" {
  count                       = var.is_production ? 1 : 0
  name                        = "AllowBastionHostCommunication"
  priority                    = 130
  direction                   = "Inbound"
  access                      = "Allow"
  protocol                    = "*"
  source_port_range           = "*"
  destination_port_ranges     = ["8080", "5701"]
  source_address_prefix       = "VirtualNetwork"
  destination_address_prefix  = "VirtualNetwork"
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.bastion[0].name
}

# Allow SSH and RDP to AKS from Bastion
resource "azurerm_network_security_rule" "bastion_ssh_rdp_outbound" {
  count                       = var.is_production ? 1 : 0
  name                        = "AllowSshRdpOutbound"
  priority                    = 100
  direction                   = "Outbound"
  access                      = "Allow"
  protocol                    = "*"
  source_port_range           = "*"
  destination_port_ranges     = ["22", "3389"]
  source_address_prefix       = "*"
  destination_address_prefix  = "VirtualNetwork"
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.bastion[0].name
}

# Allow Bastion to Azure Cloud
resource "azurerm_network_security_rule" "bastion_azure_cloud_outbound" {
  count                       = var.is_production ? 1 : 0
  name                        = "AllowAzureCloudOutbound"
  priority                    = 110
  direction                   = "Outbound"
  access                      = "Allow"
  protocol                    = "Tcp"
  source_port_range           = "*"
  destination_port_range      = "443"
  source_address_prefix       = "*"
  destination_address_prefix  = "AzureCloud"
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.bastion[0].name
}

# Allow Bastion data plane communication
resource "azurerm_network_security_rule" "bastion_data_plane_outbound" {
  count                       = var.is_production ? 1 : 0
  name                        = "AllowBastionCommunication"
  priority                    = 120
  direction                   = "Outbound"
  access                      = "Allow"
  protocol                    = "*"
  source_port_range           = "*"
  destination_port_ranges     = ["8080", "5701"]
  source_address_prefix       = "VirtualNetwork"
  destination_address_prefix  = "VirtualNetwork"
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.bastion[0].name
}

# Allow session and certificate validation
resource "azurerm_network_security_rule" "bastion_get_session_info" {
  count                       = var.is_production ? 1 : 0
  name                        = "AllowGetSessionInformation"
  priority                    = 130
  direction                   = "Outbound"
  access                      = "Allow"
  protocol                    = "*"
  source_port_range           = "*"
  destination_port_range      = "80"
  source_address_prefix       = "*"
  destination_address_prefix  = "Internet"
  resource_group_name         = var.resource_group_name
  network_security_group_name = azurerm_network_security_group.bastion[0].name
}

# ------------------------------------------------------------------------------
# NSG Flow Logs (Optional)
# ------------------------------------------------------------------------------

resource "azurerm_network_watcher_flow_log" "aks" {
  count                     = var.enable_nsg_flow_logs && var.nsg_flow_logs_storage_account_id != null ? 1 : 0
  name                      = "${var.project_name}-${var.environment}-aks-nsg-flow-log"
  network_watcher_name      = azurerm_network_watcher.main[0].name
  resource_group_name       = var.resource_group_name
  network_security_group_id = azurerm_network_security_group.aks.id
  storage_account_id        = var.nsg_flow_logs_storage_account_id
  enabled                   = true
  version                   = 2

  retention_policy {
    enabled = true
    days    = var.nsg_flow_logs_retention_days
  }

  traffic_analytics {
    enabled               = var.log_analytics_workspace_id != null
    workspace_id          = var.log_analytics_workspace_id
    workspace_region      = var.location
    workspace_resource_id = var.log_analytics_workspace_id
    interval_in_minutes   = 10
  }

  tags = merge(
    var.tags,
    {
      Environment = var.environment
      ManagedBy   = "Terraform"
    }
  )
}
