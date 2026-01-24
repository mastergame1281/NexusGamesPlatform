terraform {
  required_version = ">= 1.6.0"

  required_providers {
    linode = {
      source  = "linode/linode"
      version = "~> 2.12"
    }
  }

  cloud {
    organization = "nexusgames"

    workspaces {
      name = "nexusgames-linode-prod"
    }
  }
}
