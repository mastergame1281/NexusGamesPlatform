# ==================================================
# LKE (Linode Kubernetes Engine) Cluster
# ==================================================

resource "linode_lke_cluster" "main" {
  label       = var.cluster_name
  region      = var.region
  k8s_version = var.k8s_version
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
    high_availability = true
  }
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
