# ==================================================
# Linode Cloud Firewall for LKE
# ==================================================
#
# LKE uses Cilium CNI with VXLAN encapsulation for pod networking.
# Traffic between nodes is encapsulated, so we need to allow:
# - VXLAN (UDP 8472) between nodes
# - All traffic on private network (192.168.128.0/17)
# - Node-to-node traffic on public IPs for cross-DC communication
#
# Pod CIDR: 10.2.0.0/16
# Service CIDR: 10.128.0.0/16
# ==================================================

resource "linode_firewall" "main" {
  label = var.name
  tags  = var.tags

  # ============================================
  # Public Inbound Rules
  # ============================================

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

  # ============================================
  # Linode Private Network (Node-to-Node)
  # ============================================

  # Allow all TCP on private network
  inbound {
    label    = "allow-private-tcp"
    action   = "ACCEPT"
    protocol = "TCP"
    ports    = "1-65535"
    ipv4     = ["192.168.0.0/16"]
  }

  # Allow all UDP on private network (includes VXLAN 8472)
  inbound {
    label    = "allow-private-udp"
    action   = "ACCEPT"
    protocol = "UDP"
    ports    = "1-65535"
    ipv4     = ["192.168.0.0/16"]
  }

  # Allow ICMP on private network (for MTU discovery)
  inbound {
    label    = "allow-private-icmp"
    action   = "ACCEPT"
    protocol = "ICMP"
    ipv4     = ["192.168.0.0/16"]
  }

  # ============================================
  # Kubernetes Internal Networks
  # ============================================

  # Pod network (Cilium)
  inbound {
    label    = "allow-k8s-pods-tcp"
    action   = "ACCEPT"
    protocol = "TCP"
    ports    = "1-65535"
    ipv4     = ["10.2.0.0/16"]
  }

  inbound {
    label    = "allow-k8s-pods-udp"
    action   = "ACCEPT"
    protocol = "UDP"
    ports    = "1-65535"
    ipv4     = ["10.2.0.0/16"]
  }

  # Service network (ClusterIP)
  inbound {
    label    = "allow-k8s-svc-tcp"
    action   = "ACCEPT"
    protocol = "TCP"
    ports    = "1-65535"
    ipv4     = ["10.128.0.0/16"]
  }

  inbound {
    label    = "allow-k8s-svc-udp"
    action   = "ACCEPT"
    protocol = "UDP"
    ports    = "1-65535"
    ipv4     = ["10.128.0.0/16"]
  }

  # ============================================
  # LKE Node Public IPs (Chennai region)
  # Required for Cilium cross-node communication
  # ============================================

  # Allow traffic from Linode Chennai IP ranges
  inbound {
    label    = "allow-lke-nodes-tcp"
    action   = "ACCEPT"
    protocol = "TCP"
    ports    = "1-65535"
    ipv4     = ["172.232.96.0/20", "172.232.112.0/20", "172.235.16.0/20"]
  }

  inbound {
    label    = "allow-lke-nodes-udp"
    action   = "ACCEPT"
    protocol = "UDP"
    ports    = "1-65535"
    ipv4     = ["172.232.96.0/20", "172.232.112.0/20", "172.235.16.0/20"]
  }

  # ============================================
  # CNI Encapsulation Protocols
  # ============================================

  # IPENCAP for IP-in-IP (Calico) - Private network
  inbound {
    label    = "allow-ipencap-private"
    action   = "ACCEPT"
    protocol = "IPENCAP"
    ipv4     = ["192.168.0.0/16"]
  }

  # IPENCAP for IP-in-IP (Calico) - LKE public IPs
  inbound {
    label    = "allow-ipencap-lke"
    action   = "ACCEPT"
    protocol = "IPENCAP"
    ipv4     = ["172.232.96.0/20", "172.232.112.0/20", "172.235.16.0/20"]
  }

  # ICMP from LKE nodes (for PMTU discovery)
  inbound {
    label    = "allow-icmp-lke"
    action   = "ACCEPT"
    protocol = "ICMP"
    ipv4     = ["172.232.96.0/20", "172.232.112.0/20", "172.235.16.0/20"]
  }

  # ============================================
  # NodeBalancer (LoadBalancer Service)
  # ============================================

  inbound {
    label    = "allow-nodebalancer-tcp"
    action   = "ACCEPT"
    protocol = "TCP"
    ports    = "1-65535"
    ipv4     = ["172.232.101.47/32"]
  }

  inbound {
    label    = "allow-nodebalancer-udp"
    action   = "ACCEPT"
    protocol = "UDP"
    ports    = "1-65535"
    ipv4     = ["172.232.101.47/32"]
  }

  # Default inbound policy
  inbound_policy = "DROP"

  # ============================================
  # Outbound Rules
  # ============================================

  outbound {
    label    = "allow-all-tcp"
    action   = "ACCEPT"
    protocol = "TCP"
    ports    = "1-65535"
    ipv4     = ["0.0.0.0/0"]
    ipv6     = ["::/0"]
  }

  outbound {
    label    = "allow-all-udp"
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

  # IPENCAP for Calico cross-node pod traffic
  outbound {
    label    = "allow-ipencap-out"
    action   = "ACCEPT"
    protocol = "IPENCAP"
    ipv4     = ["0.0.0.0/0"]
  }

  # Default outbound policy
  outbound_policy = "DROP"

  # Attach to LKE nodes
  linodes = var.lke_node_ids
}
