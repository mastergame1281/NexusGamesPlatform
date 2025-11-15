# CloudFlare CDN Configuration for NexusGames
# This configuration sets up CloudFlare as a CDN and WAF for the NexusGames platform

terraform {
  required_version = ">= 1.0"

  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 4.0"
    }
  }

  # Remote state backend (configure as needed)
  backend "s3" {
    bucket = "nexusgames-terraform-state"
    key    = "cloudflare/terraform.tfstate"
    region = "us-east-1"
  }
}

# Configure CloudFlare provider
provider "cloudflare" {
  api_token = var.cloudflare_api_token
}

# Variables
variable "cloudflare_api_token" {
  description = "CloudFlare API Token"
  type        = string
  sensitive   = true
}

variable "cloudflare_account_id" {
  description = "CloudFlare Account ID"
  type        = string
}

variable "zone_name" {
  description = "Main domain name"
  type        = string
  default     = "nexusgames.io"
}

variable "origin_ip" {
  description = "Origin server IP (LoadBalancer IP from Kubernetes)"
  type        = string
}

# Get zone ID
data "cloudflare_zone" "main" {
  name = var.zone_name
}

# DNS Records
resource "cloudflare_record" "root" {
  zone_id = data.cloudflare_zone.main.id
  name    = var.zone_name
  value   = var.origin_ip
  type    = "A"
  proxied = true  # Enable CloudFlare proxy (CDN + WAF)
  ttl     = 1     # Automatic (CloudFlare managed)
}

resource "cloudflare_record" "www" {
  zone_id = data.cloudflare_zone.main.id
  name    = "www"
  value   = var.zone_name
  type    = "CNAME"
  proxied = true
  ttl     = 1
}

resource "cloudflare_record" "api" {
  zone_id = data.cloudflare_zone.main.id
  name    = "api"
  value   = var.origin_ip
  type    = "A"
  proxied = true
  ttl     = 1
}

resource "cloudflare_record" "ws" {
  zone_id = data.cloudflare_zone.main.id
  name    = "ws"
  value   = var.origin_ip
  type    = "A"
  proxied = true
  ttl     = 1
}

resource "cloudflare_record" "cdn" {
  zone_id = data.cloudflare_zone.main.id
  name    = "cdn"
  value   = var.origin_ip
  type    = "A"
  proxied = true
  ttl     = 1
}

resource "cloudflare_record" "static" {
  zone_id = data.cloudflare_zone.main.id
  name    = "static"
  value   = var.origin_ip
  type    = "A"
  proxied = true
  ttl     = 1
}

# Monitoring subdomains (not proxied for direct access)
resource "cloudflare_record" "grafana" {
  zone_id = data.cloudflare_zone.main.id
  name    = "grafana"
  value   = var.origin_ip
  type    = "A"
  proxied = false  # Direct access, no CDN
  ttl     = 300
}

resource "cloudflare_record" "kibana" {
  zone_id = data.cloudflare_zone.main.id
  name    = "kibana"
  value   = var.origin_ip
  type    = "A"
  proxied = false
  ttl     = 300
}

# Zone Settings
resource "cloudflare_zone_settings_override" "nexusgames" {
  zone_id = data.cloudflare_zone.main.id

  settings {
    # SSL/TLS
    ssl = "strict"  # Strict SSL between CloudFlare and origin
    always_use_https = "on"
    min_tls_version = "1.2"
    tls_1_3 = "on"
    automatic_https_rewrites = "on"
    opportunistic_encryption = "on"

    # Security
    security_level = "medium"
    challenge_ttl = 1800
    browser_check = "on"
    email_obfuscation = "on"
    hotlink_protection = "on"
    ip_geolocation = "on"
    server_side_exclude = "on"

    # Performance
    brotli = "on"
    early_hints = "on"
    http2 = "on"
    http3 = "on"
    zero_rtt = "on"
    ipv6 = "on"
    websockets = "on"
    pseudo_ipv4 = "add_header"

    # Caching
    always_online = "on"
    development_mode = "off"
    cache_level = "aggressive"
    browser_cache_ttl = 14400  # 4 hours

    # Network
    rocket_loader = "off"  # Can interfere with SPAs
    minify {
      css  = "on"
      js   = "on"
      html = "on"
    }

    # Mobile
    mobile_redirect {
      status           = "off"
      mobile_subdomain = ""
      strip_uri        = false
    }
  }
}

# Page Rules for caching
resource "cloudflare_page_rule" "api_bypass_cache" {
  zone_id  = data.cloudflare_zone.main.id
  target   = "api.${var.zone_name}/api/*"
  priority = 1

  actions {
    cache_level = "bypass"
    disable_performance = false
    disable_security = false
  }
}

resource "cloudflare_page_rule" "static_cache" {
  zone_id  = data.cloudflare_zone.main.id
  target   = "static.${var.zone_name}/*"
  priority = 2

  actions {
    cache_level = "cache_everything"
    edge_cache_ttl = 2592000  # 30 days
    browser_cache_ttl = 86400  # 1 day
  }
}

resource "cloudflare_page_rule" "cdn_cache" {
  zone_id  = data.cloudflare_zone.main.id
  target   = "cdn.${var.zone_name}/*"
  priority = 3

  actions {
    cache_level = "cache_everything"
    edge_cache_ttl = 604800  # 7 days
    browser_cache_ttl = 14400  # 4 hours
  }
}

# WAF Rules
resource "cloudflare_firewall_rule" "rate_limit_api" {
  zone_id     = data.cloudflare_zone.main.id
  description = "Rate limit API endpoints"
  filter_id   = cloudflare_filter.rate_limit_api.id
  action      = "challenge"
  priority    = 1
}

resource "cloudflare_filter" "rate_limit_api" {
  zone_id     = data.cloudflare_zone.main.id
  description = "API rate limiting filter"
  expression  = "(http.host eq \"api.nexusgames.io\" and rate(1m) > 1000)"
}

# Block known bad bots
resource "cloudflare_firewall_rule" "block_bad_bots" {
  zone_id     = data.cloudflare_zone.main.id
  description = "Block bad bots"
  filter_id   = cloudflare_filter.bad_bots.id
  action      = "block"
  priority    = 2
}

resource "cloudflare_filter" "bad_bots" {
  zone_id     = data.cloudflare_zone.main.id
  description = "Bad bot filter"
  expression  = "(cf.client.bot) or (cf.threat_score > 50)"
}

# Geo-blocking (example: block specific countries if needed)
resource "cloudflare_firewall_rule" "geo_block" {
  zone_id     = data.cloudflare_zone.main.id
  description = "Block specific countries (if required by compliance)"
  filter_id   = cloudflare_filter.geo_block.id
  action      = "block"
  priority    = 3
  paused      = true  # Disabled by default
}

resource "cloudflare_filter" "geo_block" {
  zone_id     = data.cloudflare_zone.main.id
  description = "Geo-blocking filter"
  expression  = "(ip.geoip.country in {\"XX\" \"YY\"})"  # Replace with actual country codes
}

# DDoS Protection (automatic with CloudFlare, but can be customized)
resource "cloudflare_rate_limit" "api_rate_limit" {
  zone_id   = data.cloudflare_zone.main.id
  threshold = 1000
  period    = 60
  description = "API endpoint rate limit"

  match {
    request {
      url_pattern = "api.nexusgames.io/api/*"
    }
  }

  action {
    mode    = "challenge"
    timeout = 86400
  }
}

# Load Balancing (for multi-region setup)
resource "cloudflare_load_balancer_pool" "us_east" {
  account_id = var.cloudflare_account_id
  name       = "us-east-pool"

  origins {
    name    = "us-east-1"
    address = var.origin_ip
    enabled = true
    weight  = 1
  }

  latitude  = 37.7749
  longitude = -122.4194

  check_regions = ["WNAM", "ENAM"]

  notification_email = "devops@nexusgames.io"
}

resource "cloudflare_load_balancer" "main" {
  zone_id          = data.cloudflare_zone.main.id
  name             = "nexusgames-lb"
  default_pool_ids = [cloudflare_load_balancer_pool.us_east.id]
  fallback_pool_id = cloudflare_load_balancer_pool.us_east.id
  description      = "Main load balancer for NexusGames"
  proxied          = true
  steering_policy  = "geo"
  session_affinity = "cookie"
  session_affinity_ttl = 3600
}

# Health Checks
resource "cloudflare_healthcheck" "api_health" {
  zone_id     = data.cloudflare_zone.main.id
  name        = "api-health-check"
  address     = "api.nexusgames.io"
  type        = "HTTPS"
  port        = 443
  method      = "GET"
  path        = "/api/v1/health"
  interval    = 60
  timeout     = 10
  retries     = 3
  expected_codes = "200"
  description = "API health check"

  header {
    header = "User-Agent"
    values = ["CloudFlare-HealthCheck"]
  }
}

# Argo Smart Routing (requires paid plan)
resource "cloudflare_argo" "main" {
  zone_id        = data.cloudflare_zone.main.id
  tiered_caching = "on"
  smart_routing  = "on"
}

# Workers for edge computing (example)
resource "cloudflare_worker_script" "api_router" {
  account_id = var.cloudflare_account_id
  name       = "api-router"
  content    = file("${path.module}/workers/api-router.js")
}

resource "cloudflare_worker_route" "api_router_route" {
  zone_id     = data.cloudflare_zone.main.id
  pattern     = "api.nexusgames.io/api/*"
  script_name = cloudflare_worker_script.api_router.name
}

# Outputs
output "zone_id" {
  value = data.cloudflare_zone.main.id
}

output "nameservers" {
  value = data.cloudflare_zone.main.name_servers
}

output "status" {
  value = data.cloudflare_zone.main.status
}
