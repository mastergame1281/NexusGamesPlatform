package kafka

import (
	"context"
	"fmt"
	"sync"
	"time"

	"github.com/nexusgamesplatform/data-hub/internal/config"
	"github.com/segmentio/kafka-go"
	"go.uber.org/zap"
)

// Producer wraps kafka-go writer for event publishing
type Producer struct {
	writer   *kafka.Writer
	logger   *zap.Logger
	mu       sync.RWMutex
	shutdown bool
}

// ProducerConfig holds producer-specific configuration
type ProducerConfig struct {
	Brokers      []string
	Topic        string
	BatchSize    int
	BatchTimeout time.Duration
	Async        bool
	RequiredAcks kafka.RequiredAcks
	Retries      int
}

// NewProducer creates a new Kafka producer
func NewProducer(cfg *config.KafkaConfig, topic string, logger *zap.Logger) (*Producer, error) {
	if len(cfg.Brokers) == 0 {
		return nil, fmt.Errorf("no kafka brokers configured")
	}

	if topic == "" {
		return nil, fmt.Errorf("topic is required")
	}

	writer := &kafka.Writer{
		Addr:         kafka.TCP(cfg.Brokers...),
		Topic:        topic,
		Balancer:     &kafka.LeastBytes{},
		BatchSize:    100,
		BatchTimeout: 10 * time.Millisecond,
		RequiredAcks: kafka.RequireAll,
		Async:        false,
		Logger:       kafka.LoggerFunc(func(msg string, args ...interface{}) { logger.Debug(fmt.Sprintf(msg, args...)) }),
		ErrorLogger:  kafka.LoggerFunc(func(msg string, args ...interface{}) { logger.Error(fmt.Sprintf(msg, args...)) }),
		MaxAttempts:  cfg.Retries,
	}

	return &Producer{
		writer: writer,
		logger: logger,
	}, nil
}

// Publish sends a single message to Kafka
func (p *Producer) Publish(ctx context.Context, key, value []byte) error {
	p.mu.RLock()
	if p.shutdown {
		p.mu.RUnlock()
		return fmt.Errorf("producer is shut down")
	}
	p.mu.RUnlock()

	msg := kafka.Message{
		Key:   key,
		Value: value,
		Time:  time.Now(),
	}

	if err := p.writer.WriteMessages(ctx, msg); err != nil {
		p.logger.Error("failed to publish message",
			zap.Error(err),
			zap.String("key", string(key)),
		)
		return fmt.Errorf("failed to publish message: %w", err)
	}

	return nil
}

// PublishBatch sends multiple messages to Kafka
func (p *Producer) PublishBatch(ctx context.Context, messages []kafka.Message) error {
	p.mu.RLock()
	if p.shutdown {
		p.mu.RUnlock()
		return fmt.Errorf("producer is shut down")
	}
	p.mu.RUnlock()

	if len(messages) == 0 {
		return nil
	}

	if err := p.writer.WriteMessages(ctx, messages...); err != nil {
		p.logger.Error("failed to publish batch",
			zap.Error(err),
			zap.Int("count", len(messages)),
		)
		return fmt.Errorf("failed to publish batch: %w", err)
	}

	p.logger.Debug("published batch", zap.Int("count", len(messages)))
	return nil
}

// PublishWithHeaders sends a message with custom headers
func (p *Producer) PublishWithHeaders(ctx context.Context, key, value []byte, headers map[string]string) error {
	p.mu.RLock()
	if p.shutdown {
		p.mu.RUnlock()
		return fmt.Errorf("producer is shut down")
	}
	p.mu.RUnlock()

	kafkaHeaders := make([]kafka.Header, 0, len(headers))
	for k, v := range headers {
		kafkaHeaders = append(kafkaHeaders, kafka.Header{
			Key:   k,
			Value: []byte(v),
		})
	}

	msg := kafka.Message{
		Key:     key,
		Value:   value,
		Time:    time.Now(),
		Headers: kafkaHeaders,
	}

	if err := p.writer.WriteMessages(ctx, msg); err != nil {
		p.logger.Error("failed to publish message with headers",
			zap.Error(err),
			zap.String("key", string(key)),
		)
		return fmt.Errorf("failed to publish message: %w", err)
	}

	return nil
}

// PublishToPartition sends a message to a specific partition
func (p *Producer) PublishToPartition(ctx context.Context, partition int, key, value []byte) error {
	p.mu.RLock()
	if p.shutdown {
		p.mu.RUnlock()
		return fmt.Errorf("producer is shut down")
	}
	p.mu.RUnlock()

	msg := kafka.Message{
		Key:       key,
		Value:     value,
		Time:      time.Now(),
		Partition: partition,
	}

	if err := p.writer.WriteMessages(ctx, msg); err != nil {
		p.logger.Error("failed to publish message to partition",
			zap.Error(err),
			zap.Int("partition", partition),
			zap.String("key", string(key)),
		)
		return fmt.Errorf("failed to publish message: %w", err)
	}

	return nil
}

// Close gracefully shuts down the producer
func (p *Producer) Close() error {
	p.mu.Lock()
	if p.shutdown {
		p.mu.Unlock()
		return nil
	}
	p.shutdown = true
	p.mu.Unlock()

	if err := p.writer.Close(); err != nil {
		p.logger.Error("failed to close producer", zap.Error(err))
		return fmt.Errorf("failed to close producer: %w", err)
	}

	p.logger.Info("kafka producer closed")
	return nil
}

// Stats returns producer statistics
func (p *Producer) Stats() kafka.WriterStats {
	return p.writer.Stats()
}

// Topic returns the topic this producer writes to
func (p *Producer) Topic() string {
	return p.writer.Topic
}
