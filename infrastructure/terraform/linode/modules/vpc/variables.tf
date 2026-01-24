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

# ==================================================
# Subnet CIDR Blocks
# ==================================================
# Default: 10.0.0.0/16 VPC range divided into /24 subnets
# Mirrors Azure subnet architecture

variable "public_lb_subnet_cidr" {
  description = "CIDR block for Public Load Balancer subnet (Kong Ingress)"
  type        = string
  default     = "10.0.1.0/24"
}

variable "k8s_nodes_subnet_cidr" {
  description = "CIDR block for Kubernetes nodes subnet (private)"
  type        = string
  default     = "10.0.2.0/24"
}

variable "database_subnet_cidr" {
  description = "CIDR block for Database subnet (private)"
  type        = string
  default     = "10.0.3.0/24"
}

variable "internal_subnet_cidr" {
  description = "CIDR block for Internal services subnet (private)"
  type        = string
  default     = "10.0.4.0/24"
}
