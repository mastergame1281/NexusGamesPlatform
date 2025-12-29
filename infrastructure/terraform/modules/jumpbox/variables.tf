# ==============================================================================
# Jump Box Variables
# ==============================================================================

variable "enabled" {
  description = "Enable Jump Box VM"
  type        = bool
  default     = false
}

variable "name_prefix" {
  description = "Prefix for resource naming"
  type        = string
}

variable "resource_group_name" {
  description = "Resource group name"
  type        = string
}

variable "location" {
  description = "Azure region"
  type        = string
}

variable "subnet_id" {
  description = "Subnet ID for Jump Box"
  type        = string
}

variable "vm_size" {
  description = "VM size (B2s recommended for cost)"
  type        = string
  default     = "Standard_B2s"
}

variable "admin_username" {
  description = "Admin username"
  type        = string
  default     = "azureuser"
}

variable "ssh_public_key" {
  description = "SSH public key for authentication"
  type        = string
}

variable "enable_public_ip" {
  description = "Enable public IP for direct SSH access"
  type        = bool
  default     = true
}

variable "enable_auto_shutdown" {
  description = "Enable auto-shutdown schedule"
  type        = bool
  default     = true
}

variable "auto_shutdown_time" {
  description = "Auto-shutdown time (24hr format, e.g., 2000 = 8 PM)"
  type        = string
  default     = "2000"
}

variable "timezone" {
  description = "Timezone for auto-shutdown"
  type        = string
  default     = "India Standard Time"
}

variable "tags" {
  description = "Resource tags"
  type        = map(string)
  default     = {}
}
