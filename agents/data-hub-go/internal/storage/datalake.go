package storage

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"sync"
	"time"

	"github.com/aws/aws-sdk-go/aws"
	"github.com/aws/aws-sdk-go/aws/credentials"
	"github.com/aws/aws-sdk-go/aws/session"
	"github.com/aws/aws-sdk-go/service/s3"
	"github.com/nexusgamesplatform/data-hub/internal/config"
	"go.uber.org/zap"
)

// DataLakeWriter interface for data lake operations (for mockability)
type DataLakeWriter interface {
	AddToBatch(event interface{}) error
	Flush(ctx context.Context) error
	Close() error
}

// DataLake implements DataLakeWriter for MinIO/S3 Parquet storage
type DataLake struct {
	s3Client        *s3.S3
	bucket          string
	partitionFormat string
	batchSize       int
	flushInterval   time.Duration
	logger          *zap.Logger

	batch       []interface{}
	batchMu     sync.Mutex
	lastFlush   time.Time
	flushTicker *time.Ticker
	stopChan    chan struct{}
	wg          sync.WaitGroup
}

// NewDataLake creates a new DataLake client
func NewDataLake(cfg *config.DataLakeConfig, logger *zap.Logger) (*DataLake, error) {
	// Configure AWS session for MinIO/S3
	sess, err := session.NewSession(&aws.Config{
		Endpoint:         aws.String(cfg.Endpoint),
		Region:           aws.String(cfg.Region),
		Credentials:      credentials.NewStaticCredentials(cfg.AccessKey, cfg.SecretKey, ""),
		DisableSSL:       aws.Bool(!cfg.UseSSL),
		S3ForcePathStyle: aws.Bool(true), // Required for MinIO
	})
	if err != nil {
		return nil, fmt.Errorf("failed to create AWS session: %w", err)
	}

	s3Client := s3.New(sess)

	dl := &DataLake{
		s3Client:        s3Client,
		bucket:          cfg.Bucket,
		partitionFormat: cfg.PartitionFormat,
		batchSize:       cfg.BatchSize,
		flushInterval:   cfg.FlushInterval,
		logger:          logger,
		batch:           make([]interface{}, 0, cfg.BatchSize),
		lastFlush:       time.Now(),
		stopChan:        make(chan struct{}),
	}

	// Start background flush timer
	dl.flushTicker = time.NewTicker(cfg.FlushInterval)
	dl.wg.Add(1)
	go dl.flushLoop()

	return dl, nil
}

// AddToBatch adds an event to the batch
func (dl *DataLake) AddToBatch(event interface{}) error {
	dl.batchMu.Lock()
	defer dl.batchMu.Unlock()

	dl.batch = append(dl.batch, event)

	// Flush if batch is full
	if len(dl.batch) >= dl.batchSize {
		return dl.flushLocked(context.Background())
	}

	return nil
}

// Flush writes the current batch to S3
func (dl *DataLake) Flush(ctx context.Context) error {
	dl.batchMu.Lock()
	defer dl.batchMu.Unlock()
	return dl.flushLocked(ctx)
}

// flushLocked performs the actual flush (must be called with lock held)
func (dl *DataLake) flushLocked(ctx context.Context) error {
	if len(dl.batch) == 0 {
		return nil
	}

	// Create partition path based on current time
	now := time.Now().UTC()
	partitionPath := dl.generatePartitionPath(now)

	// Generate unique file name
	fileName := fmt.Sprintf("%s/events_%d.json", partitionPath, now.UnixNano())

	// For simplicity, using JSON format instead of Parquet
	// In production, you'd use parquet-go to write proper Parquet files
	data, err := dl.serializeBatch()
	if err != nil {
		return fmt.Errorf("failed to serialize batch: %w", err)
	}

	// Upload to S3
	_, err = dl.s3Client.PutObjectWithContext(ctx, &s3.PutObjectInput{
		Bucket:      aws.String(dl.bucket),
		Key:         aws.String(fileName),
		Body:        bytes.NewReader(data),
		ContentType: aws.String("application/json"),
	})
	if err != nil {
		return fmt.Errorf("failed to upload to S3: %w", err)
	}

	dl.logger.Info("flushed batch to data lake",
		zap.Int("events", len(dl.batch)),
		zap.String("path", fileName),
	)

	// Clear the batch
	dl.batch = make([]interface{}, 0, dl.batchSize)
	dl.lastFlush = time.Now()

	return nil
}

// serializeBatch converts the batch to JSON (or Parquet in production)
func (dl *DataLake) serializeBatch() ([]byte, error) {
	return json.Marshal(dl.batch)
}

// generatePartitionPath generates the S3 key path based on time
func (dl *DataLake) generatePartitionPath(t time.Time) string {
	// Default format: year=YYYY/month=MM/day=DD/hour=HH
	return fmt.Sprintf("year=%d/month=%02d/day=%02d/hour=%02d",
		t.Year(), t.Month(), t.Day(), t.Hour())
}

// flushLoop runs the background flush timer
func (dl *DataLake) flushLoop() {
	defer dl.wg.Done()

	for {
		select {
		case <-dl.flushTicker.C:
			dl.batchMu.Lock()
			timeSinceLastFlush := time.Since(dl.lastFlush)
			dl.batchMu.Unlock()

			if timeSinceLastFlush >= dl.flushInterval {
				if err := dl.Flush(context.Background()); err != nil {
					dl.logger.Error("background flush failed", zap.Error(err))
				}
			}
		case <-dl.stopChan:
			return
		}
	}
}

// Close stops the flush loop and flushes remaining events
func (dl *DataLake) Close() error {
	// Stop the flush ticker
	dl.flushTicker.Stop()
	close(dl.stopChan)
	dl.wg.Wait()

	// Final flush
	if err := dl.Flush(context.Background()); err != nil {
		return fmt.Errorf("final flush failed: %w", err)
	}

	return nil
}

// BatchSize returns the current batch size
func (dl *DataLake) BatchSize() int {
	dl.batchMu.Lock()
	defer dl.batchMu.Unlock()
	return len(dl.batch)
}

// Stats returns data lake statistics
func (dl *DataLake) Stats() DataLakeStats {
	dl.batchMu.Lock()
	defer dl.batchMu.Unlock()

	return DataLakeStats{
		CurrentBatchSize: len(dl.batch),
		MaxBatchSize:     dl.batchSize,
		LastFlush:        dl.lastFlush,
		FlushInterval:    dl.flushInterval,
	}
}

// DataLakeStats holds data lake statistics
type DataLakeStats struct {
	CurrentBatchSize int           `json:"current_batch_size"`
	MaxBatchSize     int           `json:"max_batch_size"`
	LastFlush        time.Time     `json:"last_flush"`
	FlushInterval    time.Duration `json:"flush_interval"`
}
