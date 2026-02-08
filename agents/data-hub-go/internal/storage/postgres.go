package storage

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nexusgamesplatform/data-hub/internal/config"
	"go.uber.org/zap"
)

// PostgresWriter interface for PostgresDB operations (for mockability)
type PostgresWriter interface {
	Insert(ctx context.Context, event interface{}) error
	BatchInsert(ctx context.Context, events []interface{}) error
	Query(ctx context.Context, query string, args ...interface{}) ([]map[string]interface{}, error)
	Close() error
}

// TimescaleWriter is an alias for backward compatibility
// Deprecated: Use PostgresWriter instead
type TimescaleWriter = PostgresWriter

// PostgresDB implements PostgresWriter for event data storage
type PostgresDB struct {
	pool     *pgxpool.Pool
	readPool *pgxpool.Pool
	logger   *zap.Logger
}

// NewPostgresDB creates a new PostgresDB connection pool with optional read replica
func NewPostgresDB(cfg *config.PostgresConfig, logger *zap.Logger) (*PostgresDB, error) {
	dsn := fmt.Sprintf(
		"host=%s port=%d dbname=%s user=%s password=%s sslmode=%s pool_max_conns=%d pool_min_conns=%d pool_max_conn_lifetime=%s pool_max_conn_idle_time=%s",
		cfg.Host,
		cfg.Port,
		cfg.Database,
		cfg.User,
		cfg.Password,
		cfg.SSLMode,
		cfg.MaxConns,
		cfg.MinConns,
		cfg.MaxConnLifetime.String(),
		cfg.MaxConnIdleTime.String(),
	)

	poolConfig, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		return nil, fmt.Errorf("failed to parse config: %w", err)
	}

	pool, err := pgxpool.NewWithConfig(context.Background(), poolConfig)
	if err != nil {
		return nil, fmt.Errorf("failed to create connection pool: %w", err)
	}

	// Test connection
	if err := pool.Ping(context.Background()); err != nil {
		pool.Close()
		return nil, fmt.Errorf("failed to ping database: %w", err)
	}

	// Create read replica pool (falls back to primary if ReadHost not set)
	readHost := cfg.ReadHost
	if readHost == "" {
		readHost = cfg.Host
	}
	readPort := cfg.ReadPort
	if readPort == 0 {
		readPort = cfg.Port
	}

	readDsn := fmt.Sprintf(
		"host=%s port=%d dbname=%s user=%s password=%s sslmode=%s pool_max_conns=%d pool_min_conns=%d pool_max_conn_lifetime=%s pool_max_conn_idle_time=%s",
		readHost,
		readPort,
		cfg.Database,
		cfg.User,
		cfg.Password,
		cfg.SSLMode,
		cfg.MaxConns,
		cfg.MinConns,
		cfg.MaxConnLifetime.String(),
		cfg.MaxConnIdleTime.String(),
	)

	readPoolConfig, err := pgxpool.ParseConfig(readDsn)
	if err != nil {
		pool.Close()
		return nil, fmt.Errorf("failed to parse read config: %w", err)
	}

	readPool, err := pgxpool.NewWithConfig(context.Background(), readPoolConfig)
	if err != nil {
		pool.Close()
		return nil, fmt.Errorf("failed to create read connection pool: %w", err)
	}

	if err := readPool.Ping(context.Background()); err != nil {
		pool.Close()
		readPool.Close()
		return nil, fmt.Errorf("failed to ping read database: %w", err)
	}

	return &PostgresDB{
		pool:     pool,
		readPool: readPool,
		logger:   logger,
	}, nil
}

// AnonymizedEvent represents the event structure for storage
type AnonymizedEvent struct {
	PlayerHash  string                 `json:"player_hash"`
	SessionHash string                 `json:"session_hash"`
	IPCountry   string                 `json:"ip_country"`
	EventType   string                 `json:"event_type"`
	Amount      float64                `json:"amount"`
	Currency    string                 `json:"currency"`
	GameID      string                 `json:"game_id"`
	Timestamp   time.Time              `json:"timestamp"`
	Metadata    map[string]interface{} `json:"metadata,omitempty"`
	ProcessedAt time.Time              `json:"processed_at"`
}

// Insert inserts a single event into PostgresDB
func (ts *PostgresDB) Insert(ctx context.Context, event interface{}) error {
	// Convert event to AnonymizedEvent
	data, err := json.Marshal(event)
	if err != nil {
		return fmt.Errorf("failed to marshal event: %w", err)
	}

	var e AnonymizedEvent
	if err := json.Unmarshal(data, &e); err != nil {
		return fmt.Errorf("failed to unmarshal event: %w", err)
	}

	// Convert metadata to JSONB
	var metadataJSON []byte
	if e.Metadata != nil {
		metadataJSON, err = json.Marshal(e.Metadata)
		if err != nil {
			return fmt.Errorf("failed to marshal metadata: %w", err)
		}
	}

	query := `
		INSERT INTO events (
			timestamp, player_hash, session_hash, ip_country,
			event_type, amount, currency, game_id, metadata, processed_at
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
	`

	_, err = ts.pool.Exec(ctx, query,
		e.Timestamp,
		e.PlayerHash,
		e.SessionHash,
		e.IPCountry,
		e.EventType,
		e.Amount,
		e.Currency,
		e.GameID,
		metadataJSON,
		e.ProcessedAt,
	)
	if err != nil {
		return fmt.Errorf("failed to insert event: %w", err)
	}

	return nil
}

// BatchInsert inserts multiple events in a batch
func (ts *PostgresDB) BatchInsert(ctx context.Context, events []interface{}) error {
	if len(events) == 0 {
		return nil
	}

	batch := &pgx.Batch{}

	query := `
		INSERT INTO events (
			timestamp, player_hash, session_hash, ip_country,
			event_type, amount, currency, game_id, metadata, processed_at
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
	`

	for _, event := range events {
		data, err := json.Marshal(event)
		if err != nil {
			ts.logger.Warn("failed to marshal event", zap.Error(err))
			continue
		}

		var e AnonymizedEvent
		if err := json.Unmarshal(data, &e); err != nil {
			ts.logger.Warn("failed to unmarshal event", zap.Error(err))
			continue
		}

		var metadataJSON []byte
		if e.Metadata != nil {
			metadataJSON, _ = json.Marshal(e.Metadata)
		}

		batch.Queue(query,
			e.Timestamp,
			e.PlayerHash,
			e.SessionHash,
			e.IPCountry,
			e.EventType,
			e.Amount,
			e.Currency,
			e.GameID,
			metadataJSON,
			e.ProcessedAt,
		)
	}

	br := ts.pool.SendBatch(ctx, batch)
	defer br.Close()

	for i := 0; i < batch.Len(); i++ {
		if _, err := br.Exec(); err != nil {
			ts.logger.Warn("batch insert error", zap.Int("index", i), zap.Error(err))
		}
	}

	return nil
}

// Query executes a read query using the read replica pool
func (ts *PostgresDB) Query(ctx context.Context, query string, args ...interface{}) ([]map[string]interface{}, error) {
	rows, err := ts.readPool.Query(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("failed to execute query: %w", err)
	}
	defer rows.Close()

	fields := rows.FieldDescriptions()
	var results []map[string]interface{}

	for rows.Next() {
		values, err := rows.Values()
		if err != nil {
			return nil, fmt.Errorf("failed to get row values: %w", err)
		}

		row := make(map[string]interface{})
		for i, field := range fields {
			row[string(field.Name)] = values[i]
		}
		results = append(results, row)
	}

	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("row iteration error: %w", err)
	}

	return results, nil
}

// GetEventsByPlayer retrieves events for a specific player hash using the read replica
func (ts *PostgresDB) GetEventsByPlayer(ctx context.Context, playerHash string, start, end time.Time, limit int) ([]AnonymizedEvent, error) {
	query := `
		SELECT timestamp, player_hash, session_hash, ip_country,
		       event_type, amount, currency, game_id, metadata, processed_at
		FROM events
		WHERE player_hash = $1 AND timestamp >= $2 AND timestamp <= $3
		ORDER BY timestamp DESC
		LIMIT $4
	`

	rows, err := ts.readPool.Query(ctx, query, playerHash, start, end, limit)
	if err != nil {
		return nil, fmt.Errorf("failed to query events: %w", err)
	}
	defer rows.Close()

	var events []AnonymizedEvent
	for rows.Next() {
		var e AnonymizedEvent
		var metadataJSON []byte

		err := rows.Scan(
			&e.Timestamp,
			&e.PlayerHash,
			&e.SessionHash,
			&e.IPCountry,
			&e.EventType,
			&e.Amount,
			&e.Currency,
			&e.GameID,
			&metadataJSON,
			&e.ProcessedAt,
		)
		if err != nil {
			return nil, fmt.Errorf("failed to scan row: %w", err)
		}

		if len(metadataJSON) > 0 {
			json.Unmarshal(metadataJSON, &e.Metadata)
		}

		events = append(events, e)
	}

	return events, nil
}

// GetAggregatedStats retrieves aggregated statistics
// Uses standard PostgreSQL date_trunc instead of TimescaleDB time_bucket
func (ts *PostgresDB) GetAggregatedStats(ctx context.Context, interval, eventType string, start, end time.Time) ([]map[string]interface{}, error) {
	// Map interval formats to PostgreSQL date_trunc precision
	// Supported: 'hour', 'day', 'week', 'month'
	query := fmt.Sprintf(`
		SELECT date_trunc('%s', timestamp) AS bucket,
		       event_type,
		       COUNT(*) as event_count,
		       SUM(amount) as total_amount,
		       AVG(amount) as avg_amount,
		       COUNT(DISTINCT player_hash) as unique_players
		FROM events
		WHERE timestamp >= $1 AND timestamp <= $2
		  AND ($3 = '' OR event_type = $3)
		GROUP BY bucket, event_type
		ORDER BY bucket DESC
	`, interval)

	return ts.Query(ctx, query, start, end, eventType)
}

// DeleteByPlayerHash deletes all events for a player (GDPR deletion)
func (ts *PostgresDB) DeleteByPlayerHash(ctx context.Context, playerHash string) (int64, error) {
	result, err := ts.pool.Exec(ctx,
		"DELETE FROM events WHERE player_hash = $1",
		playerHash,
	)
	if err != nil {
		return 0, fmt.Errorf("failed to delete events: %w", err)
	}

	return result.RowsAffected(), nil
}

// DeleteOlderThan deletes events older than the specified time (retention)
func (ts *PostgresDB) DeleteOlderThan(ctx context.Context, before time.Time) (int64, error) {
	result, err := ts.pool.Exec(ctx,
		"DELETE FROM events WHERE timestamp < $1",
		before,
	)
	if err != nil {
		return 0, fmt.Errorf("failed to delete old events: %w", err)
	}

	return result.RowsAffected(), nil
}

// Ping checks database connectivity
func (ts *PostgresDB) Ping(ctx context.Context) error {
	return ts.pool.Ping(ctx)
}

// Close closes both the write and read connection pools
func (ts *PostgresDB) Close() error {
	ts.pool.Close()
	if ts.readPool != nil {
		ts.readPool.Close()
	}
	return nil
}

// Stats returns connection pool statistics
func (ts *PostgresDB) Stats() *pgxpool.Stat {
	return ts.pool.Stat()
}
