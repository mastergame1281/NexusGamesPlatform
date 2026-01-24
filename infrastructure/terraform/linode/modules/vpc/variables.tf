# ==================================================
# VPC Module Variables
# ==================================================

variable "vpc_name" {
  description = "Name of the VPC"
  type        = string
}

variable "region" {
  description = "Linode region"
  type        = string
}

variable "environment" {
  description = "Environment name"
  type        = string
  default     = "production"
}

variable "k8s_subnet_cidr" {
  description = "CIDR block for Kubernetes subnet"
  type        = string
  default     = "10.0.1.0/24"
}

variable "db_subnet_cidr" {
  description = "CIDR block for Database subnet"
  type        = string
  default     = "10.0.2.0/24"
}
