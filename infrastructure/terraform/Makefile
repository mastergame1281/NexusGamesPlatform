# Makefile for Terraform Operations
# Simplifies common Terraform workflows for NexusGames infrastructure

.PHONY: help init-staging init-production plan-staging plan-production apply-staging apply-production destroy-staging destroy-production validate format clean

# Default target
.DEFAULT_GOAL := help

# Colors for output
BLUE := \033[0;34m
GREEN := \033[0;32m
YELLOW := \033[0;33m
RED := \033[0;31m
NC := \033[0m # No Color

help: ## Show this help message
	@echo "$(BLUE)NexusGames Terraform Operations$(NC)"
	@echo ""
	@echo "$(GREEN)Usage:$(NC)"
	@echo "  make [target]"
	@echo ""
	@echo "$(GREEN)Targets:$(NC)"
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  $(YELLOW)%-20s$(NC) %s\n", $$1, $$2}'

init-staging: ## Initialize Terraform for staging environment
	@echo "$(BLUE)Initializing Terraform for staging...$(NC)"
	terraform init -backend-config=backend-staging.hcl -upgrade

init-production: ## Initialize Terraform for production environment
	@echo "$(BLUE)Initializing Terraform for production...$(NC)"
	terraform init -backend-config=backend-production.hcl -upgrade

plan-staging: ## Create Terraform plan for staging
	@echo "$(BLUE)Creating Terraform plan for staging...$(NC)"
	terraform plan -var-file=staging.tfvars -out=staging.tfplan
	@echo "$(GREEN)Plan saved to staging.tfplan$(NC)"

plan-production: ## Create Terraform plan for production
	@echo "$(BLUE)Creating Terraform plan for production...$(NC)"
	terraform plan -var-file=production.tfvars -out=production.tfplan
	@echo "$(GREEN)Plan saved to production.tfplan$(NC)"

apply-staging: ## Apply Terraform plan for staging
	@echo "$(YELLOW)Applying Terraform plan for staging...$(NC)"
	@read -p "Are you sure you want to apply staging changes? [y/N] " -n 1 -r; \
	echo; \
	if [[ $$REPLY =~ ^[Yy]$$ ]]; then \
		terraform apply staging.tfplan; \
		echo "$(GREEN)Staging infrastructure updated successfully$(NC)"; \
	else \
		echo "$(RED)Apply cancelled$(NC)"; \
	fi

apply-production: ## Apply Terraform plan for production (requires confirmation)
	@echo "$(RED)WARNING: You are about to apply changes to PRODUCTION!$(NC)"
	@read -p "Are you absolutely sure? Type 'production' to confirm: " confirmation; \
	if [ "$$confirmation" = "production" ]; then \
		terraform apply production.tfplan; \
		echo "$(GREEN)Production infrastructure updated successfully$(NC)"; \
	else \
		echo "$(RED)Apply cancelled - incorrect confirmation$(NC)"; \
		exit 1; \
	fi

destroy-staging: ## Destroy staging infrastructure (requires confirmation)
	@echo "$(RED)WARNING: You are about to destroy STAGING infrastructure!$(NC)"
	@read -p "Are you sure? Type 'destroy-staging' to confirm: " confirmation; \
	if [ "$$confirmation" = "destroy-staging" ]; then \
		terraform destroy -var-file=staging.tfvars; \
		echo "$(GREEN)Staging infrastructure destroyed$(NC)"; \
	else \
		echo "$(RED)Destroy cancelled$(NC)"; \
		exit 1; \
	fi

destroy-production: ## Destroy production infrastructure (strongly discouraged)
	@echo "$(RED)DANGER: You are about to destroy PRODUCTION infrastructure!$(NC)"
	@echo "$(RED)This action is irreversible and will cause service outage!$(NC)"
	@read -p "Type 'destroy-production-confirm' to proceed: " confirmation; \
	if [ "$$confirmation" = "destroy-production-confirm" ]; then \
		read -p "Final confirmation - type your email address: " email; \
		echo "$(RED)Destroying production infrastructure...$(NC)"; \
		terraform destroy -var-file=production.tfvars; \
		echo "$(GREEN)Production infrastructure destroyed by $$email$(NC)"; \
	else \
		echo "$(GREEN)Destroy cancelled$(NC)"; \
		exit 1; \
	fi

validate: ## Validate Terraform configuration
	@echo "$(BLUE)Validating Terraform configuration...$(NC)"
	terraform validate
	@echo "$(GREEN)Configuration is valid$(NC)"

format: ## Format Terraform files
	@echo "$(BLUE)Formatting Terraform files...$(NC)"
	terraform fmt -recursive
	@echo "$(GREEN)Files formatted$(NC)"

format-check: ## Check if Terraform files are formatted
	@echo "$(BLUE)Checking Terraform formatting...$(NC)"
	terraform fmt -check -recursive

lint: ## Run tfsec security scanner
	@echo "$(BLUE)Running tfsec security scanner...$(NC)"
	@which tfsec > /dev/null || (echo "$(RED)tfsec not installed. Install: https://github.com/aquasecurity/tfsec$(NC)" && exit 1)
	tfsec .

docs: ## Generate Terraform documentation
	@echo "$(BLUE)Generating Terraform documentation...$(NC)"
	@which terraform-docs > /dev/null || (echo "$(RED)terraform-docs not installed. Install: https://github.com/terraform-docs/terraform-docs$(NC)" && exit 1)
	terraform-docs markdown table . > TERRAFORM.md
	@echo "$(GREEN)Documentation generated: TERRAFORM.md$(NC)"

clean: ## Clean temporary Terraform files
	@echo "$(BLUE)Cleaning temporary files...$(NC)"
	rm -rf .terraform
	rm -f .terraform.lock.hcl
	rm -f *.tfplan
	rm -f *.tfstate.backup
	@echo "$(GREEN)Cleanup complete$(NC)"

output-staging: init-staging ## Show staging outputs
	@echo "$(BLUE)Staging Environment Outputs:$(NC)"
	terraform output

output-production: init-production ## Show production outputs
	@echo "$(BLUE)Production Environment Outputs:$(NC)"
	terraform output

state-list-staging: init-staging ## List staging state resources
	@echo "$(BLUE)Staging State Resources:$(NC)"
	terraform state list

state-list-production: init-production ## List production state resources
	@echo "$(BLUE)Production State Resources:$(NC)"
	terraform state list

cost-estimate: ## Estimate infrastructure costs (requires infracost)
	@echo "$(BLUE)Estimating infrastructure costs...$(NC)"
	@which infracost > /dev/null || (echo "$(RED)infracost not installed. Install: https://www.infracost.io/docs/$(NC)" && exit 1)
	@echo "$(YELLOW)Staging costs:$(NC)"
	infracost breakdown --path . --terraform-var-file staging.tfvars
	@echo ""
	@echo "$(YELLOW)Production costs:$(NC)"
	infracost breakdown --path . --terraform-var-file production.tfvars

refresh-staging: init-staging ## Refresh staging state
	@echo "$(BLUE)Refreshing staging state...$(NC)"
	terraform refresh -var-file=staging.tfvars

refresh-production: init-production ## Refresh production state
	@echo "$(BLUE)Refreshing production state...$(NC)"
	terraform refresh -var-file=production.tfvars

graph: ## Generate dependency graph
	@echo "$(BLUE)Generating dependency graph...$(NC)"
	terraform graph | dot -Tpng > graph.png
	@echo "$(GREEN)Graph saved to graph.png$(NC)"

upgrade-providers: ## Upgrade provider versions
	@echo "$(BLUE)Upgrading provider versions...$(NC)"
	terraform init -upgrade
	terraform providers lock -platform=linux_amd64 -platform=darwin_amd64 -platform=windows_amd64
	@echo "$(GREEN)Providers upgraded$(NC)"
