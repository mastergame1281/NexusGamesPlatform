# ==============================================================================
# Linux Jump Box VM for Private AKS Access
# ==============================================================================
# Ubuntu 22.04 LTS with Azure DevOps Agent
# Can be stopped when not in use to save costs
# ==============================================================================

# ------------------------------------------------------------------------------
# Network Interface
# ------------------------------------------------------------------------------

resource "azurerm_network_interface" "jumpbox" {
  count               = var.enabled ? 1 : 0
  name                = "${var.name_prefix}-jumpbox-nic"
  location            = var.location
  resource_group_name = var.resource_group_name

  ip_configuration {
    name                          = "internal"
    subnet_id                     = var.subnet_id
    private_ip_address_allocation = "Dynamic"
    public_ip_address_id          = var.enable_public_ip ? azurerm_public_ip.jumpbox[0].id : null
  }

  tags = var.tags
}

# ------------------------------------------------------------------------------
# Public IP (optional - for direct SSH access)
# ------------------------------------------------------------------------------

resource "azurerm_public_ip" "jumpbox" {
  count               = var.enabled && var.enable_public_ip ? 1 : 0
  name                = "${var.name_prefix}-jumpbox-pip"
  location            = var.location
  resource_group_name = var.resource_group_name
  allocation_method   = "Static"
  sku                 = "Standard"

  tags = var.tags
}

# ------------------------------------------------------------------------------
# Linux Virtual Machine
# ------------------------------------------------------------------------------

resource "azurerm_linux_virtual_machine" "jumpbox" {
  count               = var.enabled ? 1 : 0
  name                = "${var.name_prefix}-jumpbox"
  location            = var.location
  resource_group_name = var.resource_group_name
  size                = var.vm_size
  admin_username      = var.admin_username

  network_interface_ids = [azurerm_network_interface.jumpbox[0].id]

  admin_ssh_key {
    username   = var.admin_username
    public_key = var.ssh_public_key
  }

  os_disk {
    caching              = "ReadWrite"
    storage_account_type = "Standard_LRS"
    disk_size_gb         = 30
  }

  source_image_reference {
    publisher = "Canonical"
    offer     = "0001-com-ubuntu-server-jammy"
    sku       = "22_04-lts-gen2"
    version   = "latest"
  }

  # Cloud-init script to install tools
  custom_data = base64encode(<<-EOF
    #!/bin/bash
    set -e

    # Update system
    apt-get update && apt-get upgrade -y

    # Install essential tools
    apt-get install -y \
      curl \
      wget \
      git \
      jq \
      unzip \
      apt-transport-https \
      ca-certificates \
      gnupg \
      lsb-release

    # Install Azure CLI
    curl -sL https://aka.ms/InstallAzureCLIDeb | bash

    # Install kubectl
    curl -LO "https://dl.k8s.io/release/$(curl -L -s https://dl.k8s.io/release/stable.txt)/bin/linux/amd64/kubectl"
    install -o root -g root -m 0755 kubectl /usr/local/bin/kubectl

    # Install Helm
    curl https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3 | bash

    # Install Docker
    curl -fsSL https://get.docker.com | bash
    usermod -aG docker ${var.admin_username}

    # Create directory for Azure DevOps agent
    mkdir -p /opt/azagent
    chown ${var.admin_username}:${var.admin_username} /opt/azagent

    echo "Jump Box setup complete!"
  EOF
  )

  tags = merge(var.tags, {
    Purpose = "Jump Box / DevOps Agent"
    OS      = "Ubuntu 22.04 LTS"
  })
}

# ------------------------------------------------------------------------------
# Auto-shutdown (cost savings)
# ------------------------------------------------------------------------------

resource "azurerm_dev_test_global_vm_shutdown_schedule" "jumpbox" {
  count              = var.enabled && var.enable_auto_shutdown ? 1 : 0
  virtual_machine_id = azurerm_linux_virtual_machine.jumpbox[0].id
  location           = var.location
  enabled            = true

  daily_recurrence_time = var.auto_shutdown_time
  timezone              = var.timezone

  notification_settings {
    enabled = false
  }

  tags = var.tags
}
