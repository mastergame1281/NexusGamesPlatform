variable "label" {
  description = "Label for the NAT Gateway instance"
  type        = string
  default     = "nat-gateway"
}

variable "region" {
  description = "Linode region for the NAT Gateway"
  type        = string
}

variable "instance_type" {
  description = "Linode instance type for NAT Gateway"
  type        = string
  default     = "g6-nanode-1" # 1GB RAM, sufficient for NAT
}

variable "root_password" {
  description = "Root password for the NAT Gateway instance"
  type        = string
  sensitive   = true
}

variable "authorized_keys" {
  description = "SSH public keys for access"
  type        = list(string)
  default     = []
}

variable "private_network_cidr" {
  description = "CIDR of the private network to NAT"
  type        = string
  default     = "192.168.128.0/17"
}

variable "vlan_label" {
  description = "Label of the VLAN to attach to"
  type        = string
  default     = "lke-vlan"
}

variable "nat_private_ip" {
  description = "Private IP for the NAT Gateway on the VLAN"
  type        = string
  default     = "192.168.128.1/24"
}

variable "tags" {
  description = "Tags for the NAT Gateway"
  type        = list(string)
  default     = ["nat-gateway", "infrastructure"]
}
