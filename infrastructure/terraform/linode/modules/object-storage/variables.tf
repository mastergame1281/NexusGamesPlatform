variable "cluster" {
  description = "Object storage cluster (e.g., ap-south-1)"
  type        = string
}

variable "backup_bucket_name" {
  description = "Name of the backup bucket"
  type        = string
}

variable "assets_bucket_name" {
  description = "Name of the assets bucket"
  type        = string
}
