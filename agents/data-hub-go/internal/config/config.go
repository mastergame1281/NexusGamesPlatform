package config

import (
	"fmt"
	"os"
	"strings"
	"time"

	"github.com/spf13/viper"
)

// Config holds all configuration for the data-hub service
type Config struct {
	Server         ServerConfig         `mapstructure:"server"`
	Kafka          KafkaConfig          `mapstructure:"kafka"`
	Redis          RedisConfig          `mapstructure:"redis"`
	Postgres      PostgresConfig      `mapstructure:"postgres"`
	DataLake       DataLakeConfig       `mapstructure:"datalake"`
	GDPR           GDPRConfig           `mapstructure:"gdpr"`
	Metrics        MetricsConfig        `mapstructure:"metrics"`
	Logging        LoggingConfig        `mapstructure:"logging"`
	RudderStack    RudderStackConfig    `mapstructure:"rudderstack"`
	SchemaRegistry SchemaRegistryConfig `mapstructure:"schema_registry"`
}

// ServerConfig holds HTTP server settings
type ServerConfig struct {
	Host         string        `mapstructure:"host"`
	Port         int           `mapstructure:"port"`
	ReadTimeout  time.Duration `mapstructure:"read_timeout"`
	WriteTimeout time.Duration `mapstructure:"write_timeout"`
	IdleTimeout  time.Duration `mapstructure:"idle_timeout"`
}

// KafkaConfig holds Kafka connection settings
type KafkaConfig struct {
	Brokers       []string      `mapstructure:"brokers"`
	ConsumerGroup string        `mapstructure:"consumer_group"`
	Topics        []string      `mapstructure:"topics"`
	MinBytes      int           `mapstructure:"min_bytes"`
	MaxBytes      int           `mapstructure:"max_bytes"`
	MaxWait       time.Duration `mapstructure:"max_wait"`
	StartOffset   int64         `mapstructure:"start_offset"`
	Retries       int           `mapstructure:"retries"`
}

// RedisConfig holds Redis connection settings
type RedisConfig struct {
	Addresses    []string      `mapstructure:"addresses"`
	Password     string        `mapstructure:"password"`
	DB           int           `mapstructure:"db"`
	MaxRetries   int           `mapstructure:"max_retries"`
	DialTimeout  time.Duration `mapstructure:"dial_timeout"`
	ReadTimeout  time.Duration `mapstructure:"read_timeout"`
	WriteTimeout time.Duration `mapstructure:"write_timeout"`
	PoolSize     int           `mapstructure:"pool_size"`
	TTL          time.Duration `mapstructure:"ttl"`
}

// PostgresConfig holds PostgresDB connection settings
type PostgresConfig struct {
	Host            string        `mapstructure:"host"`
	Port            int           `mapstructure:"port"`
	Database        string        `mapstructure:"database"`
	User            string        `mapstructure:"user"`
	Password        string        `mapstructure:"password"`
	SSLMode         string        `mapstructure:"ssl_mode"`
	MaxConns        int           `mapstructure:"max_conns"`
	MinConns        int           `mapstructure:"min_conns"`
	MaxConnLifetime time.Duration `mapstructure:"max_conn_lifetime"`
	MaxConnIdleTime time.Duration `mapstructure:"max_conn_idle_time"`
	ReadHost        string        `mapstructure:"read_host"`
	ReadPort        int           `mapstructure:"read_port"`
}

// DataLakeConfig holds MinIO/S3 settings
type DataLakeConfig struct {
	Endpoint        string        `mapstructure:"endpoint"`
	AccessKey       string        `mapstructure:"access_key"`
	SecretKey       string        `mapstructure:"secret_key"`
	Bucket          string        `mapstructure:"bucket"`
	Region          string        `mapstructure:"region"`
	UseSSL          bool          `mapstructure:"use_ssl"`
	BatchSize       int           `mapstructure:"batch_size"`
	FlushInterval   time.Duration `mapstructure:"flush_interval"`
	PartitionFormat string        `mapstructure:"partition_format"`
}

// GDPRConfig holds GDPR compliance settings
type GDPRConfig struct {
	Salt                string        `mapstructure:"salt"`
	RetentionPeriod     time.Duration `mapstructure:"retention_period"`
	AuditRetention      time.Duration `mapstructure:"audit_retention"`
	AnonymizeFields     []string      `mapstructure:"anonymize_fields"`
	ExportRateLimit     int           `mapstructure:"export_rate_limit"`
	DeletionGracePeriod time.Duration `mapstructure:"deletion_grace_period"`
}

// MetricsConfig holds Prometheus metrics settings
type MetricsConfig struct {
	Enabled bool   `mapstructure:"enabled"`
	Port    int    `mapstructure:"port"`
	Path    string `mapstructure:"path"`
}

// LoggingConfig holds logging settings
type LoggingConfig struct {
	Level      string `mapstructure:"level"`
	Format     string `mapstructure:"format"`
	OutputPath string `mapstructure:"output_path"`
}

// RudderStackConfig holds RudderStack CDP configuration
type RudderStackConfig struct {
	Enabled       bool          `mapstructure:"enabled"`
	DataPlaneURL  string        `mapstructure:"data_plane_url"`
	WriteKey      string        `mapstructure:"write_key"`
	BatchSize     int           `mapstructure:"batch_size"`
	FlushInterval time.Duration `mapstructure:"flush_interval"`
	MaxRetries    int           `mapstructure:"max_retries"`
	Timeout       time.Duration `mapstructure:"timeout"`
	BufferSize    int           `mapstructure:"buffer_size"`
}

// SchemaRegistryConfig holds Confluent Schema Registry configuration
type SchemaRegistryConfig struct {
	Enabled  bool          `mapstructure:"enabled"`
	URL      string        `mapstructure:"url"`
	Username string        `mapstructure:"username"`
	Password string        `mapstructure:"password"`
	Timeout  time.Duration `mapstructure:"timeout"`
	CacheTTL time.Duration `mapstructure:"cache_ttl"`
}

// bindEnvVars binds standard K8s environment variables to Viper config keys.
// This enables compatibility with the NexusGames platform's standard env var naming
// (DB_HOST, KAFKA_BROKERS, etc.) while still supporting DATAHUB_ prefixed vars.
func bindEnvVars(v *viper.Viper) {
	// PostgreSQL bindings (standard platform env vars)
	v.BindEnv("postgres.host", "DB_HOST")
	v.BindEnv("postgres.port", "DB_PORT")
	v.BindEnv("postgres.database", "DB_NAME", "DB_DATABASE")
	v.BindEnv("postgres.user", "DB_USERNAME")
	v.BindEnv("postgres.password", "DB_PASSWORD")
	v.BindEnv("postgres.ssl_mode", "DB_SSL_MODE")
	v.BindEnv("postgres.read_host", "DB_READ_HOST")
	v.BindEnv("postgres.read_port", "DB_READ_PORT")

	// Kafka bindings
	v.BindEnv("kafka.brokers", "KAFKA_BROKERS")
	v.BindEnv("kafka.client_id", "KAFKA_CLIENT_ID")

	// Redis bindings (use REDIS_HOST not REDIS_URL which has redis:// prefix)
	v.BindEnv("redis.addresses", "REDIS_HOST")
	v.BindEnv("redis.password", "REDIS_PASSWORD")

	// GDPR bindings (from data-hub-go-secrets)
	v.BindEnv("gdpr.salt", "DATAHUB_GDPR_SALT", "GDPR_SALT")

	// Note: NOT binding server.port to PORT because the platform sets PORT=3000
	// (Node.js convention) but data-hub-go defaults to 8000. Use DATAHUB_SERVER_PORT
	// if you need to override the port.
}

// Load reads configuration from file and environment variables
func Load(configPath string) (*Config, error) {
	v := viper.New()

	// Set defaults
	setDefaults(v)

	// Configure Viper
	v.SetConfigType("yaml")
	v.SetEnvPrefix("DATAHUB")
	v.SetEnvKeyReplacer(strings.NewReplacer(".", "_"))
	v.AutomaticEnv()

	// Bind standard K8s env vars to Viper config keys
	// This allows reading both DATAHUB_* vars and standard platform env vars
	bindEnvVars(v)

	// Read config file if provided
	if configPath != "" {
		v.SetConfigFile(configPath)
		if err := v.ReadInConfig(); err != nil {
			return nil, fmt.Errorf("failed to read config file: %w", err)
		}
	}

	var cfg Config
	if err := v.Unmarshal(&cfg); err != nil {
		return nil, fmt.Errorf("failed to unmarshal config: %w", err)
	}

	// Post-process Redis config: construct address from REDIS_HOST:REDIS_PORT if needed
	cfg.processRedisConfig()

	if err := cfg.Validate(); err != nil {
		return nil, fmt.Errorf("config validation failed: %w", err)
	}

	return &cfg, nil
}

// processRedisConfig constructs Redis addresses from REDIS_HOST and REDIS_PORT env vars
// if the addresses are still at default localhost values
func (c *Config) processRedisConfig() {
	// Check if Redis addresses are still at default (localhost)
	if len(c.Redis.Addresses) == 1 && c.Redis.Addresses[0] == "localhost:6379" {
		// Try to construct from REDIS_HOST
		host := os.Getenv("REDIS_HOST")
		if host != "" {
			port := os.Getenv("REDIS_PORT")
			if port == "" {
				port = "6379"
			}
			c.Redis.Addresses = []string{fmt.Sprintf("%s:%s", host, port)}
		}
	}
}

// setDefaults sets default configuration values
func setDefaults(v *viper.Viper) {
	// Server defaults
	v.SetDefault("server.host", "0.0.0.0")
	v.SetDefault("server.port", 8000)
	v.SetDefault("server.read_timeout", 30*time.Second)
	v.SetDefault("server.write_timeout", 30*time.Second)
	v.SetDefault("server.idle_timeout", 60*time.Second)

	// Kafka defaults
	v.SetDefault("kafka.brokers", []string{"localhost:9092"})
	v.SetDefault("kafka.consumer_group", "datahub-consumer")
	v.SetDefault("kafka.topics", []string{"events"})
	v.SetDefault("kafka.min_bytes", 10e3)  // 10KB
	v.SetDefault("kafka.max_bytes", 10e6)  // 10MB
	v.SetDefault("kafka.max_wait", 1*time.Second)
	v.SetDefault("kafka.start_offset", -2) // Earliest
	v.SetDefault("kafka.retries", 3)

	// Redis defaults
	v.SetDefault("redis.addresses", []string{"localhost:6379"})
	v.SetDefault("redis.password", "")
	v.SetDefault("redis.db", 0)
	v.SetDefault("redis.max_retries", 3)
	v.SetDefault("redis.dial_timeout", 5*time.Second)
	v.SetDefault("redis.read_timeout", 3*time.Second)
	v.SetDefault("redis.write_timeout", 3*time.Second)
	v.SetDefault("redis.pool_size", 100)
	v.SetDefault("redis.ttl", 24*time.Hour)

	// PostgresDB defaults
	v.SetDefault("postgres.host", "localhost")
	v.SetDefault("postgres.port", 5432)
	v.SetDefault("postgres.database", "datahub")
	v.SetDefault("postgres.user", "datahub")
	v.SetDefault("postgres.password", "")
	v.SetDefault("postgres.ssl_mode", "prefer")
	v.SetDefault("postgres.max_conns", 25)
	v.SetDefault("postgres.min_conns", 5)
	v.SetDefault("postgres.max_conn_lifetime", 1*time.Hour)
	v.SetDefault("postgres.max_conn_idle_time", 30*time.Minute)

	// DataLake defaults
	v.SetDefault("datalake.endpoint", "localhost:9000")
	v.SetDefault("datalake.access_key", "")
	v.SetDefault("datalake.secret_key", "")
	v.SetDefault("datalake.bucket", "datahub-events")
	v.SetDefault("datalake.region", "us-east-1")
	v.SetDefault("datalake.use_ssl", false)
	v.SetDefault("datalake.batch_size", 10000)
	v.SetDefault("datalake.flush_interval", 1*time.Minute)
	v.SetDefault("datalake.partition_format", "year=%Y/month=%m/day=%d/hour=%H")

	// GDPR defaults
	v.SetDefault("gdpr.salt", "")
	v.SetDefault("gdpr.retention_period", 2*365*24*time.Hour)  // 2 years
	v.SetDefault("gdpr.audit_retention", 7*365*24*time.Hour)   // 7 years
	v.SetDefault("gdpr.anonymize_fields", []string{"player_id", "session_id", "ip_address"})
	v.SetDefault("gdpr.export_rate_limit", 10)
	v.SetDefault("gdpr.deletion_grace_period", 30*24*time.Hour) // 30 days

	// Metrics defaults
	v.SetDefault("metrics.enabled", true)
	v.SetDefault("metrics.port", 9090)
	v.SetDefault("metrics.path", "/metrics")

	// Logging defaults
	v.SetDefault("logging.level", "info")
	v.SetDefault("logging.format", "json")
	v.SetDefault("logging.output_path", "stdout")

	// RudderStack defaults (disabled by default)
	v.SetDefault("rudderstack.enabled", false)
	v.SetDefault("rudderstack.data_plane_url", "https://hosted.rudderlabs.com")
	v.SetDefault("rudderstack.write_key", "")
	v.SetDefault("rudderstack.batch_size", 100)
	v.SetDefault("rudderstack.flush_interval", 5*time.Second)
	v.SetDefault("rudderstack.max_retries", 3)
	v.SetDefault("rudderstack.timeout", 10*time.Second)
	v.SetDefault("rudderstack.buffer_size", 10000)

	// Schema Registry defaults (disabled by default)
	v.SetDefault("schema_registry.enabled", false)
	v.SetDefault("schema_registry.url", "http://localhost:8081")
	v.SetDefault("schema_registry.username", "")
	v.SetDefault("schema_registry.password", "")
	v.SetDefault("schema_registry.timeout", 10*time.Second)
	v.SetDefault("schema_registry.cache_ttl", 5*time.Minute)
}

// Validate checks the configuration for required fields and valid values
func (c *Config) Validate() error {
	if c.GDPR.Salt == "" {
		return fmt.Errorf("gdpr.salt is required for PII hashing")
	}

	if len(c.Kafka.Brokers) == 0 {
		return fmt.Errorf("at least one kafka broker is required")
	}

	if len(c.Kafka.Topics) == 0 {
		return fmt.Errorf("at least one kafka topic is required")
	}

	if c.DataLake.BatchSize < 1 {
		return fmt.Errorf("datalake.batch_size must be at least 1")
	}

	if c.DataLake.FlushInterval < 1*time.Second {
		return fmt.Errorf("datalake.flush_interval must be at least 1 second")
	}

	return nil
}

// GetPostgresDSN returns the PostgreSQL connection string for PostgresDB
func (c *Config) GetPostgresDSN() string {
	return fmt.Sprintf(
		"host=%s port=%d dbname=%s user=%s password=%s sslmode=%s",
		c.Postgres.Host,
		c.Postgres.Port,
		c.Postgres.Database,
		c.Postgres.User,
		c.Postgres.Password,
		c.Postgres.SSLMode,
	)
}

// GetReadPostgresDSN returns the read replica PostgreSQL connection string.
// Falls back to the primary DSN if read replica host is not configured.
func (c *Config) GetReadPostgresDSN() string {
	readHost := c.Postgres.ReadHost
	if readHost == "" {
		readHost = c.Postgres.Host
	}
	readPort := c.Postgres.ReadPort
	if readPort == 0 {
		readPort = c.Postgres.Port
	}
	return fmt.Sprintf(
		"host=%s port=%d dbname=%s user=%s password=%s sslmode=%s",
		readHost,
		readPort,
		c.Postgres.Database,
		c.Postgres.User,
		c.Postgres.Password,
		c.Postgres.SSLMode,
	)
}

// GetServerAddress returns the server listen address
func (c *Config) GetServerAddress() string {
	return fmt.Sprintf("%s:%d", c.Server.Host, c.Server.Port)
}

// GetMetricsAddress returns the metrics server listen address
func (c *Config) GetMetricsAddress() string {
	return fmt.Sprintf(":%d", c.Metrics.Port)
}
