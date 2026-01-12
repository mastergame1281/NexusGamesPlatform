package kafka

import (
	"context"
	"fmt"
	"io"
	"sync"
	"time"

	"github.com/nexusgamesplatform/data-hub/internal/config"
	"github.com/segmentio/kafka-go"
	"go.uber.org/zap"
)

// MessageHandler is a function that processes Kafka messages
type MessageHandler func(ctx context.Context, msg *kafka.Message) error

// Consumer wraps kafka-go reader with additional functionality
type Consumer struct {
	readers  []*kafka.Reader
	handler  MessageHandler
	logger   *zap.Logger
	wg       sync.WaitGroup
	shutdown chan struct{}
	mu       sync.RWMutex
	running  bool
}

// ConsumerConfig holds consumer-specific configuration
type ConsumerConfig struct {
	Brokers       []string
	GroupID       string
	Topics        []string
	MinBytes      int
	MaxBytes      int
	MaxWait       time.Duration
	StartOffset   int64
	CommitRetries int
}

// NewConsumer creates a new Kafka consumer
func NewConsumer(cfg *config.KafkaConfig, logger *zap.Logger) (*Consumer, error) {
	if len(cfg.Brokers) == 0 {
		return nil, fmt.Errorf("no kafka brokers configured")
	}

	if len(cfg.Topics) == 0 {
		return nil, fmt.Errorf("no kafka topics configured")
	}

	readers := make([]*kafka.Reader, 0, len(cfg.Topics))

	for _, topic := range cfg.Topics {
		reader := kafka.NewReader(kafka.ReaderConfig{
			Brokers:     cfg.Brokers,
			GroupID:     cfg.ConsumerGroup,
			Topic:       topic,
			MinBytes:    cfg.MinBytes,
			MaxBytes:    cfg.MaxBytes,
			MaxWait:     cfg.MaxWait,
			StartOffset: cfg.StartOffset,
			Logger:      kafka.LoggerFunc(func(msg string, args ...interface{}) { logger.Debug(fmt.Sprintf(msg, args...)) }),
			ErrorLogger: kafka.LoggerFunc(func(msg string, args ...interface{}) { logger.Error(fmt.Sprintf(msg, args...)) }),
		})
		readers = append(readers, reader)
	}

	return &Consumer{
		readers:  readers,
		logger:   logger,
		shutdown: make(chan struct{}),
	}, nil
}

// SetHandler sets the message handler function
func (c *Consumer) SetHandler(handler MessageHandler) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.handler = handler
}

// Start begins consuming messages from all topics
func (c *Consumer) Start(ctx context.Context) error {
	c.mu.Lock()
	if c.running {
		c.mu.Unlock()
		return fmt.Errorf("consumer is already running")
	}
	if c.handler == nil {
		c.mu.Unlock()
		return fmt.Errorf("no message handler set")
	}
	c.running = true
	c.mu.Unlock()

	c.logger.Info("starting kafka consumer", zap.Int("topics", len(c.readers)))

	for _, reader := range c.readers {
		c.wg.Add(1)
		go c.consumeLoop(ctx, reader)
	}

	return nil
}

// consumeLoop handles message consumption for a single reader
func (c *Consumer) consumeLoop(ctx context.Context, reader *kafka.Reader) {
	defer c.wg.Done()

	topic := reader.Config().Topic
	logger := c.logger.With(zap.String("topic", topic))
	logger.Info("starting consumer loop")

	for {
		select {
		case <-ctx.Done():
			logger.Info("consumer loop context cancelled")
			return
		case <-c.shutdown:
			logger.Info("consumer loop shutdown signal received")
			return
		default:
		}

		msg, err := reader.FetchMessage(ctx)
		if err != nil {
			if err == io.EOF || ctx.Err() != nil {
				logger.Info("consumer loop ended", zap.Error(err))
				return
			}
			logger.Error("failed to fetch message", zap.Error(err))
			continue
		}

		c.mu.RLock()
		handler := c.handler
		c.mu.RUnlock()

		if err := handler(ctx, &msg); err != nil {
			logger.Error("failed to process message",
				zap.Error(err),
				zap.Int64("offset", msg.Offset),
				zap.Int("partition", msg.Partition),
			)
			continue
		}

		if err := reader.CommitMessages(ctx, msg); err != nil {
			logger.Error("failed to commit message",
				zap.Error(err),
				zap.Int64("offset", msg.Offset),
				zap.Int("partition", msg.Partition),
			)
		}
	}
}

// Stop gracefully stops the consumer
func (c *Consumer) Stop() error {
	c.mu.Lock()
	if !c.running {
		c.mu.Unlock()
		return nil
	}
	c.running = false
	c.mu.Unlock()

	close(c.shutdown)
	c.wg.Wait()

	var errs []error
	for _, reader := range c.readers {
		if err := reader.Close(); err != nil {
			errs = append(errs, err)
		}
	}

	if len(errs) > 0 {
		return fmt.Errorf("errors closing readers: %v", errs)
	}

	c.logger.Info("kafka consumer stopped")
	return nil
}

// Stats returns consumer statistics
func (c *Consumer) Stats() []kafka.ReaderStats {
	stats := make([]kafka.ReaderStats, 0, len(c.readers))
	for _, reader := range c.readers {
		stats = append(stats, reader.Stats())
	}
	return stats
}

// IsRunning returns whether the consumer is currently running
func (c *Consumer) IsRunning() bool {
	c.mu.RLock()
	defer c.mu.RUnlock()
	return c.running
}

// Lag returns the total lag across all readers
func (c *Consumer) Lag() int64 {
	var totalLag int64
	for _, reader := range c.readers {
		totalLag += reader.Stats().Lag
	}
	return totalLag
}
