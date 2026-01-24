variable "region" {
  description = "Object storage region (e.g., in-maa)"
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
