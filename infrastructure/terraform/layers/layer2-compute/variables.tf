# infrastructure/terraform/layers/layer2-compute/variables.tf
variable "environment" {
  description = "Environment name (staging, production)"
  type        = string

  validation {
    condition     = contains(["staging", "prod", "production"], var.environment)
    error_message = "Environment must be staging, prod, or production."
  }
}

variable "location" {
  description = "Azure region"
  type        = string
}

variable "project_name" {
  description = "Project name"
  type        = string
  default     = "nexusgames"
}

# AKS Configuration
variable "aks_kubernetes_version" {
  description = "Kubernetes version"
  type        = string
  default     = "1.28"
}

variable "aks_system_node_count" {
  description = "System node pool initial count"
  type        = number
  default     = 1
}

variable "aks_system_node_vm_size" {
  description = "System node VM size"
  type        = string
  default     = "Standard_B4als_v2"
}

variable "aks_user_node_min_count" {
  description = "User node pool minimum count"
  type        = number
  default     = 2
}

variable "aks_user_node_max_count" {
  description = "User node pool maximum count"
  type        = number
  default     = 10
}

variable "aks_user_node_vm_size" {
  description = "User node VM size"
  type        = string
  default     = "Standard_B4als_v2"
}

variable "aks_sku_tier" {
  description = "AKS SKU tier"
  type        = string
  default     = "Standard"
}

variable "enable_private_cluster" {
  description = "Enable private AKS cluster"
  type        = bool
  default     = false
}

# ACR Configuration
variable "acr_sku" {
  description = "ACR SKU (Basic for staging, Premium for production)"
  type        = string
  default     = "Basic"
}

variable "enable_acr_private_endpoint" {
  description = "Enable ACR private endpoint"
  type        = bool
  default     = false
}

variable "is_production" {
  description = "Whether this is a production environment"
  type        = bool
  default     = false
}

variable "enable_defender" {
  description = "Enable Microsoft Defender for Containers (requires Log Analytics workspace)"
  type        = bool
  default     = false
}

variable "enable_key_vault_secrets_provider" {
  description = "Enable Key Vault Secrets Provider extension (not available in all regions)"
  type        = bool
  default     = false
}

variable "enable_aks_role_assignments" {
  description = "Enable AKS role assignments (requires User Access Administrator)"
  type        = bool
  default     = true
}

variable "tags" {
  description = "Common tags"
  type        = map(string)
  default     = {}
}

# Jump Box Configuration
variable "enable_jumpbox" {
  description = "Enable Jump Box VM for private AKS access"
  type        = bool
  default     = false
}

variable "jumpbox_vm_size" {
  description = "Jump Box VM size"
  type        = string
  default     = "Standard_B2s"
}

variable "jumpbox_admin_username" {
  description = "Jump Box admin username"
  type        = string
  default     = "azureuser"
}

variable "jumpbox_ssh_public_key" {
  description = "SSH public key for Jump Box authentication"
  type        = string
  default     = ""
}

variable "jumpbox_enable_public_ip" {
  description = "Enable public IP for Jump Box"
  type        = bool
  default     = true
}

variable "jumpbox_enable_auto_shutdown" {
  description = "Enable auto-shutdown for Jump Box"
  type        = bool
  default     = true
}

variable "jumpbox_auto_shutdown_time" {
  description = "Auto-shutdown time (24hr format)"
  type        = string
  default     = "2000"
}
