package metrics

import (
	"net/http"
	"sync"
	"time"

	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promhttp"
	"go.uber.org/zap"
)

// Collector holds all Prometheus metrics for the data-hub service
type Collector struct {
	// Counters
	eventsProcessed *prometheus.CounterVec
	eventsErrors    *prometheus.CounterVec
	kafkaMessages   *prometheus.CounterVec
	gdprRequests    *prometheus.CounterVec

	// Gauges
	activeConnections *prometheus.GaugeVec
	queueSize         *prometheus.GaugeVec
	windowCount       prometheus.Gauge
	aggregationCount  prometheus.Gauge

	// Histograms
	processingDuration *prometheus.HistogramVec
	kafkaLag           *prometheus.HistogramVec
	batchSize          *prometheus.HistogramVec

	// Summaries
	eventSize *prometheus.SummaryVec

	logger   *zap.Logger
	registry *prometheus.Registry
	mu       sync.RWMutex
}

// CollectorConfig holds metrics configuration
type CollectorConfig struct {
	Namespace string
	Subsystem string
}

// NewCollector creates a new metrics collector
func NewCollector(cfg CollectorConfig, logger *zap.Logger) *Collector {
	if cfg.Namespace == "" {
		cfg.Namespace = "datahub"
	}

	registry := prometheus.NewRegistry()

	c := &Collector{
		logger:   logger,
		registry: registry,
	}

	// Initialize counters
	c.eventsProcessed = prometheus.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: cfg.Namespace,
			Name:      "events_processed_total",
			Help:      "Total number of events processed",
		},
		[]string{"event_type", "status"},
	)

	c.eventsErrors = prometheus.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: cfg.Namespace,
			Name:      "events_errors_total",
			Help:      "Total number of event processing errors",
		},
		[]string{"error_type"},
	)

	c.kafkaMessages = prometheus.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: cfg.Namespace,
			Name:      "kafka_messages_total",
			Help:      "Total number of Kafka messages consumed/produced",
		},
		[]string{"topic", "direction"},
	)

	c.gdprRequests = prometheus.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: cfg.Namespace,
			Name:      "gdpr_requests_total",
			Help:      "Total number of GDPR requests",
		},
		[]string{"request_type", "status"},
	)

	// Initialize gauges
	c.activeConnections = prometheus.NewGaugeVec(
		prometheus.GaugeOpts{
			Namespace: cfg.Namespace,
			Name:      "active_connections",
			Help:      "Number of active connections",
		},
		[]string{"connection_type"},
	)

	c.queueSize = prometheus.NewGaugeVec(
		prometheus.GaugeOpts{
			Namespace: cfg.Namespace,
			Name:      "queue_size",
			Help:      "Current size of internal queues",
		},
		[]string{"queue_name"},
	)

	c.windowCount = prometheus.NewGauge(
		prometheus.GaugeOpts{
			Namespace: cfg.Namespace,
			Name:      "active_windows",
			Help:      "Number of active time windows",
		},
	)

	c.aggregationCount = prometheus.NewGauge(
		prometheus.GaugeOpts{
			Namespace: cfg.Namespace,
			Name:      "active_aggregations",
			Help:      "Number of active aggregations",
		},
	)

	// Initialize histograms
	c.processingDuration = prometheus.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: cfg.Namespace,
			Name:      "event_processing_duration_seconds",
			Help:      "Duration of event processing",
			Buckets:   []float64{.001, .005, .01, .025, .05, .1, .25, .5, 1, 2.5, 5, 10},
		},
		[]string{"event_type"},
	)

	c.kafkaLag = prometheus.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: cfg.Namespace,
			Name:      "kafka_consumer_lag",
			Help:      "Kafka consumer lag in messages",
			Buckets:   []float64{0, 10, 100, 1000, 10000, 100000, 1000000},
		},
		[]string{"topic", "partition"},
	)

	c.batchSize = prometheus.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: cfg.Namespace,
			Name:      "batch_size",
			Help:      "Size of batches written to storage",
			Buckets:   []float64{1, 10, 100, 500, 1000, 5000, 10000},
		},
		[]string{"storage_type"},
	)

	// Initialize summaries
	c.eventSize = prometheus.NewSummaryVec(
		prometheus.SummaryOpts{
			Namespace:  cfg.Namespace,
			Name:       "event_size_bytes",
			Help:       "Size of events in bytes",
			Objectives: map[float64]float64{0.5: 0.05, 0.9: 0.01, 0.99: 0.001},
		},
		[]string{"event_type"},
	)

	// Register all metrics
	registry.MustRegister(
		c.eventsProcessed,
		c.eventsErrors,
		c.kafkaMessages,
		c.gdprRequests,
		c.activeConnections,
		c.queueSize,
		c.windowCount,
		c.aggregationCount,
		c.processingDuration,
		c.kafkaLag,
		c.batchSize,
		c.eventSize,
	)

	// Register default Go metrics
	registry.MustRegister(prometheus.NewGoCollector())
	registry.MustRegister(prometheus.NewProcessCollector(prometheus.ProcessCollectorOpts{}))

	return c
}

// IncrementProcessed increments the processed events counter
func (c *Collector) IncrementProcessed() {
	c.eventsProcessed.WithLabelValues("all", "success").Inc()
}

// IncrementProcessedWithType increments the processed events counter with event type
func (c *Collector) IncrementProcessedWithType(eventType string) {
	c.eventsProcessed.WithLabelValues(eventType, "success").Inc()
}

// IncrementError increments the error counter
func (c *Collector) IncrementError(errorType string) {
	c.eventsErrors.WithLabelValues(errorType).Inc()
}

// IncrementKafkaConsumed increments the Kafka consumed messages counter
func (c *Collector) IncrementKafkaConsumed(topic string) {
	c.kafkaMessages.WithLabelValues(topic, "consumed").Inc()
}

// IncrementKafkaProduced increments the Kafka produced messages counter
func (c *Collector) IncrementKafkaProduced(topic string) {
	c.kafkaMessages.WithLabelValues(topic, "produced").Inc()
}

// IncrementGDPRRequest increments the GDPR requests counter
func (c *Collector) IncrementGDPRRequest(requestType, status string) {
	c.gdprRequests.WithLabelValues(requestType, status).Inc()
}

// SetActiveConnections sets the active connections gauge
func (c *Collector) SetActiveConnections(connectionType string, count float64) {
	c.activeConnections.WithLabelValues(connectionType).Set(count)
}

// SetQueueSize sets the queue size gauge
func (c *Collector) SetQueueSize(queueName string, size float64) {
	c.queueSize.WithLabelValues(queueName).Set(size)
}

// SetWindowCount sets the active windows gauge
func (c *Collector) SetWindowCount(count float64) {
	c.windowCount.Set(count)
}

// SetAggregationCount sets the active aggregations gauge
func (c *Collector) SetAggregationCount(count float64) {
	c.aggregationCount.Set(count)
}

// ObserveProcessingTime records event processing duration
func (c *Collector) ObserveProcessingTime(seconds float64) {
	c.processingDuration.WithLabelValues("all").Observe(seconds)
}

// ObserveProcessingTimeWithType records event processing duration with type
func (c *Collector) ObserveProcessingTimeWithType(eventType string, seconds float64) {
	c.processingDuration.WithLabelValues(eventType).Observe(seconds)
}

// ObserveKafkaLag records Kafka consumer lag
func (c *Collector) ObserveKafkaLag(topic, partition string, lag float64) {
	c.kafkaLag.WithLabelValues(topic, partition).Observe(lag)
}

// ObserveBatchSize records batch size
func (c *Collector) ObserveBatchSize(storageType string, size float64) {
	c.batchSize.WithLabelValues(storageType).Observe(size)
}

// ObserveEventSize records event size
func (c *Collector) ObserveEventSize(eventType string, sizeBytes float64) {
	c.eventSize.WithLabelValues(eventType).Observe(sizeBytes)
}

// Handler returns the HTTP handler for Prometheus metrics
func (c *Collector) Handler() http.Handler {
	return promhttp.HandlerFor(c.registry, promhttp.HandlerOpts{
		EnableOpenMetrics: true,
	})
}

// Registry returns the Prometheus registry
func (c *Collector) Registry() *prometheus.Registry {
	return c.registry
}

// Timer helps measure function duration
type Timer struct {
	start     time.Time
	collector *Collector
	eventType string
}

// NewTimer creates a new timer
func (c *Collector) NewTimer(eventType string) *Timer {
	return &Timer{
		start:     time.Now(),
		collector: c,
		eventType: eventType,
	}
}

// ObserveDuration records the duration since the timer was created
func (t *Timer) ObserveDuration() {
	t.collector.ObserveProcessingTimeWithType(t.eventType, time.Since(t.start).Seconds())
}

// HealthMetrics holds health-related metrics
type HealthMetrics struct {
	Uptime           time.Duration `json:"uptime"`
	EventsProcessed  uint64        `json:"events_processed"`
	ErrorRate        float64       `json:"error_rate"`
	ProcessingTimeP99 float64      `json:"processing_time_p99_ms"`
	KafkaLag         int64         `json:"kafka_lag"`
	QueueUtilization float64       `json:"queue_utilization"`
}

// GetHealthMetrics returns current health metrics
func (c *Collector) GetHealthMetrics() HealthMetrics {
	// This is a simplified version - in production, you'd gather actual metrics
	return HealthMetrics{
		Uptime:           0,
		EventsProcessed:  0,
		ErrorRate:        0,
		ProcessingTimeP99: 0,
		KafkaLag:         0,
		QueueUtilization: 0,
	}
}
