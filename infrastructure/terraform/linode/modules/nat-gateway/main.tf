# NAT Gateway Module for Linode
# Provides a static outbound IP for cluster traffic to external APIs (e.g., GSC)

terraform {
  required_providers {
    linode = {
      source  = "linode/linode"
      version = "~> 2.0"
    }
  }
}

# Reserve a static IP for the NAT Gateway
resource "linode_instance_ip" "nat_static_ip" {
  linode_id = linode_instance.nat_gateway.id
  public    = true
}

# NAT Gateway instance
resource "linode_instance" "nat_gateway" {
  label           = var.label
  region          = var.region
  type            = var.instance_type
  image           = "linode/debian12"
  root_pass       = var.root_password
  authorized_keys = var.authorized_keys
  private_ip      = true

  tags = var.tags

  # Enable IP forwarding and configure NAT
  stackscript_id = linode_stackscript.nat_setup.id
  stackscript_data = {
    "private_network" = var.private_network_cidr
  }
}

# StackScript to configure NAT Gateway
resource "linode_stackscript" "nat_setup" {
  label       = "${var.label}-setup"
  description = "Configure NAT Gateway with iptables"
  images      = ["linode/debian12"]
  script      = <<-EOF
    #!/bin/bash
    # <UDF name="private_network" label="Private Network CIDR" default="192.168.128.0/17"/>

    set -e

    # Update system
    apt-get update && apt-get upgrade -y

    # Install iptables-persistent
    DEBIAN_FRONTEND=noninteractive apt-get install -y iptables-persistent

    # Enable IP forwarding
    echo 'net.ipv4.ip_forward = 1' >> /etc/sysctl.conf
    sysctl -p

    # Get the public interface (usually eth0)
    PUBLIC_IF=$(ip route | grep default | awk '{print $5}')

    # Configure iptables for NAT
    iptables -t nat -A POSTROUTING -s $PRIVATE_NETWORK -o $PUBLIC_IF -j MASQUERADE
    iptables -A FORWARD -i eth1 -o $PUBLIC_IF -j ACCEPT
    iptables -A FORWARD -i $PUBLIC_IF -o eth1 -m state --state RELATED,ESTABLISHED -j ACCEPT

    # Save iptables rules
    iptables-save > /etc/iptables/rules.v4

    # Enable iptables-persistent
    systemctl enable netfilter-persistent

    echo "NAT Gateway configured successfully"
  EOF
}

# Attach to the same VLAN as the LKE cluster
resource "linode_instance_config" "nat_config" {
  linode_id = linode_instance.nat_gateway.id
  label     = "nat-config"

  interface {
    purpose = "public"
  }

  interface {
    purpose      = "vlan"
    label        = var.vlan_label
    ipam_address = var.nat_private_ip
  }

  booted = true
}
