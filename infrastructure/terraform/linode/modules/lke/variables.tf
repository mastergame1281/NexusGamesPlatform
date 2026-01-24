variable "cluster_name" {
  description = "Name of the LKE cluster"
  type        = string
}

variable "region" {
  description = "Linode region"
  type        = string
}

variable "k8s_version" {
  description = "Kubernetes version"
  type        = string
}

variable "node_type" {
  description = "Linode instance type for nodes"
  type        = string
}

variable "node_count" {
  description = "Number of nodes in the pool"
  type        = number
}

variable "autoscaler_enabled" {
  description = "Enable cluster autoscaler"
  type        = bool
  default     = false
}

variable "autoscaler_min" {
  description = "Minimum nodes for autoscaler"
  type        = number
  default     = 1
}

variable "autoscaler_max" {
  description = "Maximum nodes for autoscaler"
  type        = number
  default     = 10
}

variable "tags" {
  description = "Tags to apply to the cluster"
  type        = list(string)
  default     = []
}
