terraform {
  required_version = ">= 1.6.0"

  required_providers {
    linode = {
      source  = "linode/linode"
      version = "~> 2.30" # Standard LKE (upgrade to ~> 3.0 for LKE Enterprise)
    }
  }

  cloud {
    organization = "nexusgames"

    workspaces {
      name = "nexusgames-linode-prod"
    }
  }
}
