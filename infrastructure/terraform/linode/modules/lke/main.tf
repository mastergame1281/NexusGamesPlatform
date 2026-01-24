# ==================================================
# LKE (Linode Kubernetes Engine) Cluster
# ==================================================

# Get available LKE versions
data "linode_lke_versions" "available" {}

locals {
  # Use specified version if available, otherwise use latest
  available_versions = [for v in data.linode_lke_versions.available.versions : v.id]
  k8s_version        = contains(local.available_versions, var.k8s_version) ? var.k8s_version : local.available_versions[0]
}

resource "linode_lke_cluster" "main" {
  label       = var.cluster_name
  region      = var.region
  k8s_version = local.k8s_version
  tags        = var.tags

  pool {
    type  = var.node_type
    count = var.node_count

    dynamic "autoscaler" {
      for_each = var.autoscaler_enabled ? [1] : []
      content {
        min = var.autoscaler_min
        max = var.autoscaler_max
      }
    }
  }

  control_plane {
    high_availability = var.high_availability
  }

  # External Kubernetes Control Plane (Optional - for private networking)
  # external_pool_tags = var.external_pool_tags
}

# Get node pool details for firewall attachment
data "linode_lke_cluster" "main" {
  id = linode_lke_cluster.main.id
}

locals {
  # Extract node IDs from all pools
  node_ids = flatten([
    for pool in data.linode_lke_cluster.main.pools : [
      for node in pool.nodes : node.instance_id
    ]
  ])
}

# Get public IPs of LKE nodes for database allowlist
data "linode_instances" "lke_nodes" {
  filter {
    name   = "id"
    values = local.node_ids
  }

  depends_on = [linode_lke_cluster.main]
}

locals {
  node_public_ips = [for instance in data.linode_instances.lke_nodes.instances : instance.ip_address]
}

# ==================================================
# Block Storage Volumes for Persistent Data
# ==================================================

resource "linode_volume" "data_volumes" {
  count  = var.create_volumes ? var.node_count : 0

  label  = "${var.cluster_name}-data-vol-${count.index + 1}"
  region = var.region
  size   = var.volume_size_gb
  tags   = var.tags
}
