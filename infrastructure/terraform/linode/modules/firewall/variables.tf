variable "name" {
  description = "Name of the firewall"
  type        = string
}

variable "lke_node_ids" {
  description = "List of Linode instance IDs to attach firewall to"
  type        = list(number)
  default     = []
}

variable "allowed_ssh_ips" {
  description = "IP addresses allowed for SSH access"
  type        = list(string)
  default     = []
}

variable "tags" {
  description = "Tags for the firewall"
  type        = list(string)
  default     = []
}
