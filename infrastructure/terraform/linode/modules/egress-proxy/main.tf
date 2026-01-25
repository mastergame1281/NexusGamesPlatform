# Egress Proxy with Static IP for Linode LKE
# Provides a single static outbound IP for GSC API calls

terraform {
  required_providers {
    linode = {
      source  = "linode/linode"
      version = "~> 2.0"
    }
  }
}

# Reserve a static IP
resource "linode_reserved_ip" "egress" {
  region = var.region
}

# Egress Proxy instance
resource "linode_instance" "egress_proxy" {
  label           = var.label
  region          = var.region
  type            = var.instance_type
  image           = "linode/debian12"
  root_pass       = var.root_password
  authorized_keys = var.authorized_keys
  private_ip      = true

  tags = var.tags

  # Cloud-init script to configure tinyproxy
  metadata {
    user_data = base64encode(<<-EOF
      #!/bin/bash
      set -e

      # Update and install tinyproxy
      apt-get update
      apt-get install -y tinyproxy ufw

      # Configure tinyproxy
      cat > /etc/tinyproxy/tinyproxy.conf << 'PROXYCONF'
User tinyproxy
Group tinyproxy
Port 8888
Timeout 600
DefaultErrorFile "/usr/share/tinyproxy/default.html"
StatFile "/usr/share/tinyproxy/stats.html"
LogFile "/var/log/tinyproxy/tinyproxy.log"
LogLevel Info
MaxClients 100
MinSpareServers 5
MaxSpareServers 20
StartServers 10
MaxRequestsPerChild 0
# Allow Linode private networks
Allow 192.168.0.0/16
Allow 10.0.0.0/8
ViaProxyName "egress-proxy"
PROXYCONF

      # Restart tinyproxy
      systemctl restart tinyproxy
      systemctl enable tinyproxy

      # Configure firewall
      ufw default deny incoming
      ufw default allow outgoing
      ufw allow ssh
      ufw allow from 192.168.0.0/16 to any port 8888
      ufw allow from 10.0.0.0/8 to any port 8888
      ufw --force enable

      echo "Egress proxy configured successfully" > /var/log/egress-setup.log
    EOF
    )
  }
}

# Assign the reserved IP to the instance
resource "linode_instance_ip" "assign_reserved" {
  linode_id = linode_instance.egress_proxy.id
  public    = true
  address   = linode_reserved_ip.egress.address
}
