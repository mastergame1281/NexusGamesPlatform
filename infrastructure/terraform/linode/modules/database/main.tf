# ==================================================
# Linode Managed PostgreSQL Database (v2)
# ==================================================

resource "linode_database_postgresql_v2" "main" {
  label          = var.cluster_name
  region         = var.region
  engine_id      = var.engine_version
  type           = var.node_type
  cluster_size   = var.node_count # Must be 1 (standalone) or 3 (HA)
  allow_list     = var.allow_list

  updates {
    day_of_week = "sunday"
    duration    = 3
    frequency   = "weekly"
    hour_of_day = 3
  }
}

# Wait for database to be ready
resource "time_sleep" "wait_for_db" {
  depends_on      = [linode_database_postgresql_v2.main]
  create_duration = "60s"
}
