variable "cluster_name" {
  description = "Name of the database cluster"
  type        = string
}

variable "region" {
  description = "Linode region"
  type        = string
}

variable "engine_version" {
  description = "Database engine version (e.g., postgresql/16)"
  type        = string
}

variable "node_type" {
  description = "Linode instance type for database nodes"
  type        = string
}

variable "node_count" {
  description = "Number of database nodes"
  type        = number
  default     = 1
}

variable "allow_list" {
  description = "List of IP addresses allowed to access the database"
  type        = list(string)
  default     = []
}

variable "tags" {
  description = "Tags for the database"
  type        = list(string)
  default     = []
}
