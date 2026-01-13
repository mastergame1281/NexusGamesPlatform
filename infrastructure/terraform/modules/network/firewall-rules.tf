# Azure Firewall Rules for SaaS Services
# Allowlist for Knock and Twilio external services

variable "firewall_name" {
  description = "Azure Firewall name"
  type        = string
  default     = ""
}

variable "firewall_policy_id" {
  description = "Azure Firewall Policy ID"
  type        = string
  default     = ""
}

variable "enable_firewall_rules" {
  description = "Enable Azure Firewall rules (set to true if using Azure Firewall)"
  type        = bool
  default     = false
}

variable "aks_subnet_cidr" {
  description = "AKS subnet CIDR for source addresses"
  type        = string
  default     = "10.0.1.0/24"
}

# Firewall Rule Collection Group for Platform Services
resource "azurerm_firewall_policy_rule_collection_group" "platform_services" {
  count              = var.enable_firewall_rules ? 1 : 0
  name               = "nexusgames-platform-services"
  firewall_policy_id = var.firewall_policy_id
  priority           = 100

  # Application Rules (FQDN-based)
  application_rule_collection {
    name     = "saas-services"
    priority = 100
    action   = "Allow"

    # Knock Notification Service
    rule {
      name = "knock-api"
      protocols {
        type = "Https"
        port = 443
      }
      source_addresses = [var.aks_subnet_cidr]
      destination_fqdns = [
        "api.knock.app",
        "*.knock.app"
      ]
    }

    # Twilio Verify Service
    rule {
      name = "twilio-api"
      protocols {
        type = "Https"
        port = 443
      }
      source_addresses = [var.aks_subnet_cidr]
      destination_fqdns = [
        "api.twilio.com",
        "verify.twilio.com",
        "*.twilio.com"
      ]
    }

    # PostHog Cloud (if using cloud instead of self-hosted)
    rule {
      name = "posthog-cloud"
      protocols {
        type = "Https"
        port = 443
      }
      source_addresses = [var.aks_subnet_cidr]
      destination_fqdns = [
        "app.posthog.com",
        "*.posthog.com"
      ]
    }

    # RudderStack Cloud (if using cloud instead of self-hosted)
    rule {
      name = "rudderstack-cloud"
      protocols {
        type = "Https"
        port = 443
      }
      source_addresses = [var.aks_subnet_cidr]
      destination_fqdns = [
        "*.rudderlabs.com",
        "*.rudderstack.com"
      ]
    }

    # Confluent Cloud Schema Registry (if using cloud)
    rule {
      name = "confluent-cloud"
      protocols {
        type = "Https"
        port = 443
      }
      source_addresses = [var.aks_subnet_cidr]
      destination_fqdns = [
        "*.confluent.cloud",
        "*.azure.confluent.cloud"
      ]
    }

    # Azure Container Registry (for pulling images)
    rule {
      name = "azure-acr"
      protocols {
        type = "Https"
        port = 443
      }
      source_addresses = [var.aks_subnet_cidr]
      destination_fqdns = [
        "*.azurecr.io",
        "*.data.mcr.microsoft.com",
        "mcr.microsoft.com"
      ]
    }

    # Docker Hub (for public images)
    rule {
      name = "docker-hub"
      protocols {
        type = "Https"
        port = 443
      }
      source_addresses = [var.aks_subnet_cidr]
      destination_fqdns = [
        "*.docker.io",
        "*.docker.com",
        "registry-1.docker.io",
        "production.cloudflare.docker.com"
      ]
    }
  }

  # Network Rules (IP/Port-based)
  network_rule_collection {
    name     = "azure-services"
    priority = 200
    action   = "Allow"

    # Azure Monitor / Log Analytics
    rule {
      name                  = "azure-monitor"
      protocols             = ["TCP"]
      source_addresses      = [var.aks_subnet_cidr]
      destination_addresses = ["AzureMonitor"]
      destination_ports     = ["443"]
    }

    # Azure Key Vault
    rule {
      name                  = "azure-keyvault"
      protocols             = ["TCP"]
      source_addresses      = [var.aks_subnet_cidr]
      destination_addresses = ["AzureKeyVault"]
      destination_ports     = ["443"]
    }

    # Azure Storage (for Blob Storage)
    rule {
      name                  = "azure-storage"
      protocols             = ["TCP"]
      source_addresses      = [var.aks_subnet_cidr]
      destination_addresses = ["Storage"]
      destination_ports     = ["443"]
    }

    # NTP for time synchronization
    rule {
      name                  = "ntp"
      protocols             = ["UDP"]
      source_addresses      = [var.aks_subnet_cidr]
      destination_addresses = ["*"]
      destination_ports     = ["123"]
    }
  }

  # DNAT Rules (if needed for inbound traffic)
  # nat_rule_collection {
  #   name     = "inbound-nat"
  #   priority = 300
  #   action   = "Dnat"
  # }
}

# Network Security Group Rules (alternative to Azure Firewall)
# Use this if not using Azure Firewall but want NSG-based filtering

resource "azurerm_network_security_rule" "allow_knock_outbound" {
  count                       = var.enable_firewall_rules ? 0 : 1
  name                        = "allow-knock-outbound"
  priority                    = 100
  direction                   = "Outbound"
  access                      = "Allow"
  protocol                    = "Tcp"
  source_port_range           = "*"
  destination_port_range      = "443"
  source_address_prefix       = var.aks_subnet_cidr
  destination_address_prefix  = "Internet"
  resource_group_name         = var.resource_group_name
  network_security_group_name = "${var.environment}-aks-nsg"

  # Note: NSG doesn't support FQDN filtering
  # For FQDN filtering, use Azure Firewall or a proxy
}

# Output for IP allowlisting (provide to Knock/Twilio if needed)
output "outbound_ips_for_allowlisting" {
  description = "Outbound IP addresses for SaaS service allowlisting"
  value       = "Configure these IPs in Knock/Twilio if they require IP allowlisting"
}
