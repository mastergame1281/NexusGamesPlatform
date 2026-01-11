package storage

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/nexusgamesplatform/data-hub/internal/config"
	"github.com/redis/go-redis/v9"
	"go.uber.org/zap"
)

// RedisClient interface for Redis operations (for mockability)
type RedisClient interface {
	StoreEvent(ctx context.Context, event interface{}) error
	GetEvent(ctx context.Context, key string) ([]byte, error)
	GetPlayerEvents(ctx context.Context, playerHash string, limit int64) ([][]byte, error)
	GetRecentEvents(ctx context.Context, eventType string, limit int64) ([][]byte, error)
	IncrementCounter(ctx context.Context, key string, delta int64) (int64, error)
	SetWithExpiry(ctx context.Context, key string, value interface{}, ttl time.Duration) error
	Delete(ctx context.Context, keys ...string) error
	Ping(ctx context.Context) error
	Close() error
}

// Redis implements RedisClient for hot data caching
type Redis struct {
	client *redis.Client
	ttl    time.Duration
	logger *zap.Logger
}

// NewRedis creates a new Redis client
func NewRedis(cfg *config.RedisConfig, logger *zap.Logger) (*Redis, error) {
	if len(cfg.Addresses) == 0 {
		return nil, fmt.Errorf("no redis addresses configured")
	}

	client := redis.NewClient(&redis.Options{
		Addr:         cfg.Addresses[0],
		Password:     cfg.Password,
		DB:           cfg.DB,
		MaxRetries:   cfg.MaxRetries,
		DialTimeout:  cfg.DialTimeout,
		ReadTimeout:  cfg.ReadTimeout,
		WriteTimeout: cfg.WriteTimeout,
		PoolSize:     cfg.PoolSize,
	})

	// Test connection
	ctx, cancel := context.WithTimeout(context.Background(), cfg.DialTimeout)
	defer cancel()

	if err := client.Ping(ctx).Err(); err != nil {
		return nil, fmt.Errorf("failed to connect to redis: %w", err)
	}

	return &Redis{
		client: client,
		ttl:    cfg.TTL,
		logger: logger,
	}, nil
}

// StoreEvent stores an anonymized event in Redis
func (r *Redis) StoreEvent(ctx context.Context, event interface{}) error {
	data, err := json.Marshal(event)
	if err != nil {
		return fmt.Errorf("failed to marshal event: %w", err)
	}

	// Extract event details for key generation
	type eventWithDetails struct {
		PlayerHash string    `json:"player_hash"`
		EventType  string    `json:"event_type"`
		Timestamp  time.Time `json:"timestamp"`
	}

	var details eventWithDetails
	if err := json.Unmarshal(data, &details); err != nil {
		return fmt.Errorf("failed to extract event details: %w", err)
	}

	// Generate unique key
	key := fmt.Sprintf("event:%s:%s:%d",
		details.PlayerHash,
		details.EventType,
		details.Timestamp.UnixNano(),
	)

	// Store the event
	if err := r.client.Set(ctx, key, data, r.ttl).Err(); err != nil {
		return fmt.Errorf("failed to store event: %w", err)
	}

	// Add to player's event list
	playerKey := fmt.Sprintf("player:%s:events", details.PlayerHash)
	if err := r.client.LPush(ctx, playerKey, key).Err(); err != nil {
		r.logger.Warn("failed to add event to player list", zap.Error(err))
	}

	// Trim player's event list to last 1000 events
	if err := r.client.LTrim(ctx, playerKey, 0, 999).Err(); err != nil {
		r.logger.Warn("failed to trim player event list", zap.Error(err))
	}

	// Set TTL on player key
	if err := r.client.Expire(ctx, playerKey, r.ttl).Err(); err != nil {
		r.logger.Warn("failed to set expiry on player key", zap.Error(err))
	}

	// Add to event type list (for real-time queries)
	typeKey := fmt.Sprintf("events:%s", details.EventType)
	if err := r.client.ZAdd(ctx, typeKey, redis.Z{
		Score:  float64(details.Timestamp.UnixNano()),
		Member: key,
	}).Err(); err != nil {
		r.logger.Warn("failed to add event to type index", zap.Error(err))
	}

	// Trim type index to last 10000 events
	if err := r.client.ZRemRangeByRank(ctx, typeKey, 0, -10001).Err(); err != nil {
		r.logger.Warn("failed to trim type index", zap.Error(err))
	}

	return nil
}

// GetEvent retrieves an event by key
func (r *Redis) GetEvent(ctx context.Context, key string) ([]byte, error) {
	data, err := r.client.Get(ctx, key).Bytes()
	if err == redis.Nil {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("failed to get event: %w", err)
	}
	return data, nil
}

// GetPlayerEvents retrieves recent events for a player
func (r *Redis) GetPlayerEvents(ctx context.Context, playerHash string, limit int64) ([][]byte, error) {
	playerKey := fmt.Sprintf("player:%s:events", playerHash)

	// Get event keys
	keys, err := r.client.LRange(ctx, playerKey, 0, limit-1).Result()
	if err != nil {
		return nil, fmt.Errorf("failed to get player event keys: %w", err)
	}

	if len(keys) == 0 {
		return nil, nil
	}

	// Get events in batch
	pipe := r.client.Pipeline()
	cmds := make([]*redis.StringCmd, len(keys))
	for i, key := range keys {
		cmds[i] = pipe.Get(ctx, key)
	}

	if _, err := pipe.Exec(ctx); err != nil && err != redis.Nil {
		return nil, fmt.Errorf("failed to get events: %w", err)
	}

	events := make([][]byte, 0, len(keys))
	for _, cmd := range cmds {
		data, err := cmd.Bytes()
		if err == nil {
			events = append(events, data)
		}
	}

	return events, nil
}

// GetRecentEvents retrieves recent events by type
func (r *Redis) GetRecentEvents(ctx context.Context, eventType string, limit int64) ([][]byte, error) {
	typeKey := fmt.Sprintf("events:%s", eventType)

	// Get event keys from sorted set (most recent first)
	keys, err := r.client.ZRevRange(ctx, typeKey, 0, limit-1).Result()
	if err != nil {
		return nil, fmt.Errorf("failed to get event keys: %w", err)
	}

	if len(keys) == 0 {
		return nil, nil
	}

	// Get events in batch
	pipe := r.client.Pipeline()
	cmds := make([]*redis.StringCmd, len(keys))
	for i, key := range keys {
		cmds[i] = pipe.Get(ctx, key)
	}

	if _, err := pipe.Exec(ctx); err != nil && err != redis.Nil {
		return nil, fmt.Errorf("failed to get events: %w", err)
	}

	events := make([][]byte, 0, len(keys))
	for _, cmd := range cmds {
		data, err := cmd.Bytes()
		if err == nil {
			events = append(events, data)
		}
	}

	return events, nil
}

// IncrementCounter increments a counter
func (r *Redis) IncrementCounter(ctx context.Context, key string, delta int64) (int64, error) {
	return r.client.IncrBy(ctx, key, delta).Result()
}

// SetWithExpiry sets a value with custom expiry
func (r *Redis) SetWithExpiry(ctx context.Context, key string, value interface{}, ttl time.Duration) error {
	data, err := json.Marshal(value)
	if err != nil {
		return fmt.Errorf("failed to marshal value: %w", err)
	}
	return r.client.Set(ctx, key, data, ttl).Err()
}

// Delete removes keys from Redis
func (r *Redis) Delete(ctx context.Context, keys ...string) error {
	if len(keys) == 0 {
		return nil
	}
	return r.client.Del(ctx, keys...).Err()
}

// Ping checks Redis connectivity
func (r *Redis) Ping(ctx context.Context) error {
	return r.client.Ping(ctx).Err()
}

// Close closes the Redis connection
func (r *Redis) Close() error {
	return r.client.Close()
}

// Stats returns Redis client statistics
func (r *Redis) Stats() *redis.PoolStats {
	return r.client.PoolStats()
}
