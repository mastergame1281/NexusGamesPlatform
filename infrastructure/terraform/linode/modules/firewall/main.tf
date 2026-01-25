# ==================================================
# Linode Cloud Firewall
# ==================================================

resource "linode_firewall" "main" {
  label = var.name
  tags  = var.tags

  # Inbound rules
  inbound {
    label    = "allow-https"
    action   = "ACCEPT"
    protocol = "TCP"
    ports    = "443"
    ipv4     = ["0.0.0.0/0"]
    ipv6     = ["::/0"]
  }

  inbound {
    label    = "allow-http"
    action   = "ACCEPT"
    protocol = "TCP"
    ports    = "80"
    ipv4     = ["0.0.0.0/0"]
    ipv6     = ["::/0"]
  }

  inbound {
    label    = "allow-nodeport-range"
    action   = "ACCEPT"
    protocol = "TCP"
    ports    = "30000-32767"
    ipv4     = ["0.0.0.0/0"]
    ipv6     = ["::/0"]
  }

  # Allow SSH from specific IPs only
  dynamic "inbound" {
    for_each = length(var.allowed_ssh_ips) > 0 ? [1] : []
    content {
      label    = "allow-ssh"
      action   = "ACCEPT"
      protocol = "TCP"
      ports    = "22"
      ipv4     = var.allowed_ssh_ips
    }
  }

  # Allow all internal traffic between nodes (Linode private network)
  inbound {
    label    = "allow-internal"
    action   = "ACCEPT"
    protocol = "TCP"
    ports    = "1-65535"
    ipv4     = ["192.168.128.0/17"]
  }

  inbound {
    label    = "allow-internal-udp"
    action   = "ACCEPT"
    protocol = "UDP"
    ports    = "1-65535"
    ipv4     = ["192.168.128.0/17"]
  }

  # Allow Kubernetes pod network traffic
  inbound {
    label    = "allow-k8s-pods"
    action   = "ACCEPT"
    protocol = "TCP"
    ports    = "1-65535"
    ipv4     = ["10.2.0.0/16"] # LKE pod CIDR
  }

  inbound {
    label    = "allow-k8s-pods-udp"
    action   = "ACCEPT"
    protocol = "UDP"
    ports    = "1-65535"
    ipv4     = ["10.2.0.0/16"]
  }

  # Allow Kubernetes service network traffic
  inbound {
    label    = "allow-k8s-services"
    action   = "ACCEPT"
    protocol = "TCP"
    ports    = "1-65535"
    ipv4     = ["10.128.0.0/16"] # LKE service CIDR
  }

  inbound {
    label    = "allow-k8s-services-udp"
    action   = "ACCEPT"
    protocol = "UDP"
    ports    = "1-65535"
    ipv4     = ["10.128.0.0/16"]
  }

  # Allow IPENCAP protocol for Calico CNI cross-node communication
  inbound {
    label    = "allow-ipencap"
    action   = "ACCEPT"
    protocol = "IPENCAP"
    ipv4     = ["192.168.128.0/17"] # Linode private network (node-to-node)
  }

  # Default inbound policy
  inbound_policy = "DROP"

  # Outbound rules - allow all
  outbound {
    label    = "allow-all-outbound"
    action   = "ACCEPT"
    protocol = "TCP"
    ports    = "1-65535"
    ipv4     = ["0.0.0.0/0"]
    ipv6     = ["::/0"]
  }

  outbound {
    label    = "allow-all-outbound-udp"
    action   = "ACCEPT"
    protocol = "UDP"
    ports    = "1-65535"
    ipv4     = ["0.0.0.0/0"]
    ipv6     = ["::/0"]
  }

  outbound {
    label    = "allow-icmp"
    action   = "ACCEPT"
    protocol = "ICMP"
    ipv4     = ["0.0.0.0/0"]
    ipv6     = ["::/0"]
  }

  # Default outbound policy
  outbound_policy = "DROP"

  # Attach to LKE nodes
  linodes = var.lke_node_ids
}
