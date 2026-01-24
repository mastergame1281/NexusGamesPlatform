# ==================================================
# Linode Managed PostgreSQL Database
# ==================================================

resource "linode_database_postgresql" "main" {
  label             = var.cluster_name
  region            = var.region
  engine_id         = var.engine_version
  type              = var.node_type
  cluster_size      = var.node_count
  encrypted         = true
  ssl_connection    = true
  allow_list        = var.allow_list

  updates {
    day_of_week   = "sunday"
    duration      = 3
    frequency     = "weekly"
    hour_of_day   = 3
  }
}

# Wait for database to be ready
resource "time_sleep" "wait_for_db" {
  depends_on      = [linode_database_postgresql.main]
  create_duration = "60s"
}
