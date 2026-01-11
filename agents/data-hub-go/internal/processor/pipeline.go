package processor

import (
	"context"
	"encoding/json"
	"fmt"
	"sync"
	"time"

	"github.com/nexusgamesplatform/data-hub/internal/audit"
	"github.com/nexusgamesplatform/data-hub/internal/gdpr"
	intkafka "github.com/nexusgamesplatform/data-hub/internal/kafka"
	"github.com/nexusgamesplatform/data-hub/internal/metrics"
	"github.com/nexusgamesplatform/data-hub/internal/storage"
	"github.com/segmentio/kafka-go"
	"go.uber.org/zap"
)

// Event represents a raw incoming event
type Event struct {
	PlayerID   string                 `json:"player_id"`
	SessionID  string                 `json:"session_id"`
	IPAddress  string                 `json:"ip_address"`
	IPCountry  string                 `json:"ip_country"`
	EventType  string                 `json:"event_type"`
	Amount     float64                `json:"amount"`
	Currency   string                 `json:"currency"`
	GameID     string                 `json:"game_id"`
	Timestamp  time.Time              `json:"timestamp"`
	Metadata   map[string]interface{} `json:"metadata,omitempty"`
}

// AnonymizedEvent represents a GDPR-compliant event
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

// PipelineConfig holds pipeline configuration
type PipelineConfig struct {
	Workers         int
	BufferSize      int
	ProcessTimeout  time.Duration
	EnableRedis     bool
	EnableDataLake  bool
	EnableTimescale bool
}

// Pipeline orchestrates event processing
type Pipeline struct {
	kafka      *intkafka.Consumer
	windows    *WindowManager
	aggregator *Aggregator
	redis      storage.RedisClient
	dataLake   storage.DataLakeWriter
	timescale  storage.TimescaleWriter
	gdpr       *gdpr.Processor
	audit      *audit.Logger
	metrics    *metrics.Collector
	logger     *zap.Logger
	config     PipelineConfig

	eventChan chan *kafka.Message
	wg        sync.WaitGroup
	stopChan  chan struct{}
	running   bool
	mu        sync.RWMutex
}

// Interfaces for storage components (for mockability)
type (
	// RedisClient interface for Redis operations
	RedisClient = storage.RedisClient

	// DataLakeWriter interface for data lake operations
	DataLakeWriter = storage.DataLakeWriter

	// TimescaleWriter interface for TimescaleDB operations
	TimescaleWriter = storage.TimescaleWriter
)

// NewPipeline creates a new event processing pipeline
func NewPipeline(
	kafkaConsumer *intkafka.Consumer,
	windowManager *WindowManager,
	aggregator *Aggregator,
	redis storage.RedisClient,
	dataLake storage.DataLakeWriter,
	timescale storage.TimescaleWriter,
	gdprProcessor *gdpr.Processor,
	auditLogger *audit.Logger,
	metricsCollector *metrics.Collector,
	logger *zap.Logger,
	config PipelineConfig,
) *Pipeline {
	if config.Workers == 0 {
		config.Workers = 4
	}
	if config.BufferSize == 0 {
		config.BufferSize = 10000
	}
	if config.ProcessTimeout == 0 {
		config.ProcessTimeout = 30 * time.Second
	}

	return &Pipeline{
		kafka:      kafkaConsumer,
		windows:    windowManager,
		aggregator: aggregator,
		redis:      redis,
		dataLake:   dataLake,
		timescale:  timescale,
		gdpr:       gdprProcessor,
		audit:      auditLogger,
		metrics:    metricsCollector,
		logger:     logger,
		config:     config,
		eventChan:  make(chan *kafka.Message, config.BufferSize),
		stopChan:   make(chan struct{}),
	}
}

// Start starts the pipeline
func (p *Pipeline) Start(ctx context.Context) error {
	p.mu.Lock()
	if p.running {
		p.mu.Unlock()
		return fmt.Errorf("pipeline is already running")
	}
	p.running = true
	p.mu.Unlock()

	p.logger.Info("starting pipeline", zap.Int("workers", p.config.Workers))

	// Set up Kafka message handler
	p.kafka.SetHandler(func(ctx context.Context, msg *kafka.Message) error {
		select {
		case p.eventChan <- msg:
			return nil
		case <-ctx.Done():
			return ctx.Err()
		}
	})

	// Start worker goroutines
	for i := 0; i < p.config.Workers; i++ {
		p.wg.Add(1)
		go p.worker(ctx, i)
	}

	// Start Kafka consumer
	if err := p.kafka.Start(ctx); err != nil {
		return fmt.Errorf("failed to start kafka consumer: %w", err)
	}

	return nil
}

// worker processes events from the channel
func (p *Pipeline) worker(ctx context.Context, id int) {
	defer p.wg.Done()

	logger := p.logger.With(zap.Int("worker", id))
	logger.Info("worker started")

	for {
		select {
		case <-ctx.Done():
			logger.Info("worker context cancelled")
			return
		case <-p.stopChan:
			logger.Info("worker stop signal received")
			return
		case msg := <-p.eventChan:
			if err := p.ProcessEvent(ctx, msg); err != nil {
				logger.Error("failed to process event",
					zap.Error(err),
					zap.Int64("offset", msg.Offset),
				)
				p.metrics.IncrementError("process_event")
			} else {
				p.metrics.IncrementProcessed()
			}
		}
	}
}

// ProcessEvent processes a single Kafka message
func (p *Pipeline) ProcessEvent(ctx context.Context, msg *kafka.Message) error {
	startTime := time.Now()

	// Create context with timeout
	ctx, cancel := context.WithTimeout(ctx, p.config.ProcessTimeout)
	defer cancel()

	// Deserialize event
	event, err := p.deserialize(msg)
	if err != nil {
		p.metrics.IncrementError("deserialize")
		return fmt.Errorf("deserialize: %w", err)
	}

	// Anonymize PII data
	anonymizedEvent := p.gdpr.AnonymizeEvent(event)
	anonymizedEvent.ProcessedAt = time.Now()

	// Log data access for audit trail
	p.audit.LogAccess(ctx, event.PlayerID, "event_processed", map[string]interface{}{
		"event_type": event.EventType,
		"game_id":    event.GameID,
	})

	// Add to window manager
	p.windows.Add(anonymizedEvent)

	// Update aggregations
	p.aggregator.Update(anonymizedEvent)

	// Store in Redis (hot data cache)
	if p.config.EnableRedis && p.redis != nil {
		if err := p.redis.StoreEvent(ctx, anonymizedEvent); err != nil {
			p.logger.Warn("failed to store event in redis", zap.Error(err))
			p.metrics.IncrementError("redis_store")
			// Don't fail the pipeline for Redis errors
		}
	}

	// Add to data lake batch
	if p.config.EnableDataLake && p.dataLake != nil {
		if err := p.dataLake.AddToBatch(anonymizedEvent); err != nil {
			p.logger.Warn("failed to add event to data lake batch", zap.Error(err))
			p.metrics.IncrementError("datalake_batch")
		}
	}

	// Insert into TimescaleDB
	if p.config.EnableTimescale && p.timescale != nil {
		if err := p.timescale.Insert(ctx, anonymizedEvent); err != nil {
			p.logger.Warn("failed to insert event into timescale", zap.Error(err))
			p.metrics.IncrementError("timescale_insert")
			// Don't fail the pipeline for TimescaleDB errors
		}
	}

	// Record processing time
	p.metrics.ObserveProcessingTime(time.Since(startTime).Seconds())

	return nil
}

// deserialize converts a Kafka message to an Event
func (p *Pipeline) deserialize(msg *kafka.Message) (*Event, error) {
	var event Event
	if err := json.Unmarshal(msg.Value, &event); err != nil {
		return nil, fmt.Errorf("json unmarshal: %w", err)
	}

	// Set timestamp from Kafka message if not provided
	if event.Timestamp.IsZero() {
		event.Timestamp = msg.Time
	}

	return &event, nil
}

// Stop gracefully stops the pipeline
func (p *Pipeline) Stop() error {
	p.mu.Lock()
	if !p.running {
		p.mu.Unlock()
		return nil
	}
	p.running = false
	p.mu.Unlock()

	p.logger.Info("stopping pipeline")

	// Signal workers to stop
	close(p.stopChan)

	// Stop Kafka consumer
	if err := p.kafka.Stop(); err != nil {
		p.logger.Error("failed to stop kafka consumer", zap.Error(err))
	}

	// Wait for workers to finish
	p.wg.Wait()

	// Flush data lake batches
	if p.dataLake != nil {
		if err := p.dataLake.Flush(context.Background()); err != nil {
			p.logger.Error("failed to flush data lake", zap.Error(err))
		}
	}

	// Stop window manager
	if p.windows != nil {
		p.windows.Stop()
	}

	// Stop aggregator
	if p.aggregator != nil {
		p.aggregator.Stop()
	}

	p.logger.Info("pipeline stopped")
	return nil
}

// IsRunning returns whether the pipeline is running
func (p *Pipeline) IsRunning() bool {
	p.mu.RLock()
	defer p.mu.RUnlock()
	return p.running
}

// Stats returns pipeline statistics
func (p *Pipeline) Stats() PipelineStats {
	return PipelineStats{
		Running:        p.IsRunning(),
		QueueSize:      len(p.eventChan),
		Workers:        p.config.Workers,
		WindowStats:    p.windows.GetWindowStats(),
		AggregatorStats: p.aggregator.Stats(),
		KafkaLag:       p.kafka.Lag(),
	}
}

// PipelineStats holds pipeline statistics
type PipelineStats struct {
	Running         bool            `json:"running"`
	QueueSize       int             `json:"queue_size"`
	Workers         int             `json:"workers"`
	WindowStats     WindowStats     `json:"window_stats"`
	AggregatorStats AggregatorStats `json:"aggregator_stats"`
	KafkaLag        int64           `json:"kafka_lag"`
}

// Health returns the health status of the pipeline
func (p *Pipeline) Health() PipelineHealth {
	return PipelineHealth{
		Healthy:    p.IsRunning() && len(p.eventChan) < p.config.BufferSize/2,
		Running:    p.IsRunning(),
		QueueUsage: float64(len(p.eventChan)) / float64(p.config.BufferSize),
		KafkaLag:   p.kafka.Lag(),
	}
}

// PipelineHealth holds pipeline health information
type PipelineHealth struct {
	Healthy    bool    `json:"healthy"`
	Running    bool    `json:"running"`
	QueueUsage float64 `json:"queue_usage"`
	KafkaLag   int64   `json:"kafka_lag"`
}
