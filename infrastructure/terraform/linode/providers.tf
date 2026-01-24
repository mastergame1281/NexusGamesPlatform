provider "linode" {
  # Token provided via LINODE_TOKEN environment variable in Terraform Cloud
  #
  # When LKE Enterprise becomes available, add:
  #   api_version = "v4beta"
  # And set tier = "enterprise" in LKE module
}
