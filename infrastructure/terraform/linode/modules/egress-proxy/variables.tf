variable "label" {
  description = "Label for the egress proxy instance"
  type        = string
  default     = "egress-proxy"
}

variable "region" {
  description = "Linode region"
  type        = string
}

variable "instance_type" {
  description = "Linode instance type"
  type        = string
  default     = "g6-nanode-1" # 1GB RAM, sufficient for proxy
}

variable "root_password" {
  description = "Root password for the instance"
  type        = string
  sensitive   = true
}

variable "authorized_keys" {
  description = "SSH public keys"
  type        = list(string)
  default     = []
}

variable "tags" {
  description = "Tags for the instance"
  type        = list(string)
  default     = ["egress-proxy", "infrastructure"]
}
