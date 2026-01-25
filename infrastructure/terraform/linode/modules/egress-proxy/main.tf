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

# Egress Proxy instance
resource "linode_instance" "egress_proxy" {
  label           = var.label
  region          = var.region
  type            = var.instance_type
  image           = "linode/debian12"
  root_pass       = var.root_password
  authorized_keys = var.authorized_keys
  private_ip      = true
  booted          = true

  tags = var.tags
}

# Add a reserved IP to the instance (this IP persists even if instance is rebuilt)
resource "linode_instance_ip" "reserved" {
  linode_id = linode_instance.egress_proxy.id
  public    = true
  rdns      = "egress.${var.label}.nexusgames.xyz"
}

# Configure the proxy using remote-exec after instance is ready
resource "null_resource" "configure_proxy" {
  depends_on = [linode_instance.egress_proxy]

  triggers = {
    instance_id = linode_instance.egress_proxy.id
  }

  connection {
    type        = "ssh"
    user        = "root"
    password    = var.root_password
    host        = tolist(linode_instance.egress_proxy.ipv4)[0]
    timeout     = "5m"
  }

  provisioner "remote-exec" {
    inline = [
      "apt-get update",
      "apt-get install -y tinyproxy ufw",

      # Configure tinyproxy
      "cat > /etc/tinyproxy/tinyproxy.conf << 'PROXYEOF'",
      "User tinyproxy",
      "Group tinyproxy",
      "Port 8888",
      "Timeout 600",
      "DefaultErrorFile \"/usr/share/tinyproxy/default.html\"",
      "StatFile \"/usr/share/tinyproxy/stats.html\"",
      "LogFile \"/var/log/tinyproxy/tinyproxy.log\"",
      "LogLevel Info",
      "MaxClients 100",
      "MinSpareServers 5",
      "MaxSpareServers 20",
      "StartServers 10",
      "MaxRequestsPerChild 0",
      "Allow 192.168.0.0/16",
      "Allow 10.0.0.0/8",
      "ViaProxyName \"egress-proxy\"",
      "PROXYEOF",

      # Restart tinyproxy
      "systemctl restart tinyproxy",
      "systemctl enable tinyproxy",

      # Configure firewall
      "ufw default deny incoming",
      "ufw default allow outgoing",
      "ufw allow ssh",
      "ufw allow from 192.168.0.0/16 to any port 8888",
      "ufw allow from 10.0.0.0/8 to any port 8888",
      "echo 'y' | ufw enable",

      "echo 'Egress proxy configured successfully'"
    ]
  }
}
