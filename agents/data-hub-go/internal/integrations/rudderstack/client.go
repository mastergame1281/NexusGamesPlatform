package rudderstack

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"sync"
	"time"

	"go.uber.org/zap"
)

// Client wraps RudderStack event routing functionality
type Client struct {
	dataPlaneURL string
	writeKey     string
	httpClient   *http.Client
	logger       *zap.Logger
	config       Config
	eventChan    chan *Event
	wg           sync.WaitGroup
	stopChan     chan struct{}
	running      bool
	mu           sync.RWMutex
}

// Config holds RudderStack configuration
type Config struct {
	DataPlaneURL string
	WriteKey     string
	BatchSize    int
	FlushInterval time.Duration
	MaxRetries   int
	Timeout      time.Duration
	BufferSize   int
	Enabled      bool
}

// Event represents a RudderStack event
type Event struct {
	Type       string                 `json:"type"`
	UserID     string                 `json:"userId,omitempty"`
	AnonymousID string                `json:"anonymousId,omitempty"`
	Event      string                 `json:"event,omitempty"`
	Properties map[string]interface{} `json:"properties,omitempty"`
	Context    *EventContext          `json:"context,omitempty"`
	Timestamp  time.Time              `json:"timestamp"`
	MessageID  string                 `json:"messageId,omitempty"`
}

// EventContext provides additional context for events
type EventContext struct {
	App     *AppContext     `json:"app,omitempty"`
	Library *LibraryContext `json:"library,omitempty"`
	Traits  map[string]interface{} `json:"traits,omitempty"`
}

// AppContext identifies the application
type AppContext struct {
	Name      string `json:"name"`
	Version   string `json:"version"`
	Namespace string `json:"namespace,omitempty"`
}

// LibraryContext identifies the SDK
type LibraryContext struct {
	Name    string `json:"name"`
	Version string `json:"version"`
}

// Batch represents a batch of events for the RudderStack API
type Batch struct {
	Batch    []*Event `json:"batch"`
	SentAt   time.Time `json:"sentAt"`
}

// DefaultConfig returns default RudderStack configuration
func DefaultConfig() Config {
	return Config{
		BatchSize:     100,
		FlushInterval: 5 * time.Second,
		MaxRetries:    3,
		Timeout:       10 * time.Second,
		BufferSize:    10000,
		Enabled:       false,
	}
}

// NewClient creates a new RudderStack client
func NewClient(cfg Config, logger *zap.Logger) (*Client, error) {
	if !cfg.Enabled {
		logger.Info("RudderStack integration disabled")
		return &Client{config: cfg, logger: logger}, nil
	}

	if cfg.DataPlaneURL == "" {
		return nil, fmt.Errorf("RudderStack data plane URL is required")
	}
	if cfg.WriteKey == "" {
		return nil, fmt.Errorf("RudderStack write key is required")
	}

	client := &Client{
		dataPlaneURL: cfg.DataPlaneURL,
		writeKey:     cfg.WriteKey,
		httpClient: &http.Client{
			Timeout: cfg.Timeout,
		},
		logger:    logger,
		config:    cfg,
		eventChan: make(chan *Event, cfg.BufferSize),
		stopChan:  make(chan struct{}),
	}

	return client, nil
}

// Start begins the background event batching and flushing
func (c *Client) Start(ctx context.Context) error {
	if !c.config.Enabled {
		return nil
	}

	c.mu.Lock()
	if c.running {
		c.mu.Unlock()
		return fmt.Errorf("client already running")
	}
	c.running = true
	c.mu.Unlock()

	c.wg.Add(1)
	go c.batchWorker(ctx)

	c.logger.Info("RudderStack client started",
		zap.String("data_plane_url", c.dataPlaneURL),
		zap.Int("batch_size", c.config.BatchSize),
	)

	return nil
}

// batchWorker collects events and sends them in batches
func (c *Client) batchWorker(ctx context.Context) {
	defer c.wg.Done()

	batch := make([]*Event, 0, c.config.BatchSize)
	ticker := time.NewTicker(c.config.FlushInterval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			c.flushBatch(batch)
			return
		case <-c.stopChan:
			c.flushBatch(batch)
			return
		case event := <-c.eventChan:
			batch = append(batch, event)
			if len(batch) >= c.config.BatchSize {
				c.flushBatch(batch)
				batch = make([]*Event, 0, c.config.BatchSize)
			}
		case <-ticker.C:
			if len(batch) > 0 {
				c.flushBatch(batch)
				batch = make([]*Event, 0, c.config.BatchSize)
			}
		}
	}
}

// flushBatch sends a batch of events to RudderStack
func (c *Client) flushBatch(events []*Event) {
	if len(events) == 0 {
		return
	}

	batch := &Batch{
		Batch:  events,
		SentAt: time.Now().UTC(),
	}

	data, err := json.Marshal(batch)
	if err != nil {
		c.logger.Error("failed to marshal batch", zap.Error(err))
		return
	}

	for attempt := 0; attempt < c.config.MaxRetries; attempt++ {
		if err := c.sendBatch(data); err != nil {
			c.logger.Warn("failed to send batch, retrying",
				zap.Error(err),
				zap.Int("attempt", attempt+1),
				zap.Int("batch_size", len(events)),
			)
			time.Sleep(time.Duration(attempt+1) * time.Second)
			continue
		}

		c.logger.Debug("batch sent successfully",
			zap.Int("batch_size", len(events)),
		)
		return
	}

	c.logger.Error("failed to send batch after retries",
		zap.Int("batch_size", len(events)),
	)
}

// sendBatch sends the batch payload to RudderStack API
func (c *Client) sendBatch(data []byte) error {
	url := fmt.Sprintf("%s/v1/batch", c.dataPlaneURL)

	req, err := http.NewRequest("POST", url, nil)
	if err != nil {
		return fmt.Errorf("create request: %w", err)
	}

	req.Header.Set("Content-Type", "application/json")
	req.SetBasicAuth(c.writeKey, "")

	// Create new request with body
	req, err = http.NewRequest("POST", url, jsonReader(data))
	if err != nil {
		return fmt.Errorf("create request with body: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.SetBasicAuth(c.writeKey, "")

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("http request: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("unexpected status code: %d", resp.StatusCode)
	}

	return nil
}

// Track sends a track event
func (c *Client) Track(userID, event string, properties map[string]interface{}) error {
	if !c.config.Enabled {
		return nil
	}

	return c.enqueue(&Event{
		Type:       "track",
		UserID:     userID,
		Event:      event,
		Properties: properties,
		Timestamp:  time.Now().UTC(),
		Context:    c.defaultContext(),
	})
}

// TrackAnonymous sends a track event with anonymous ID (for GDPR-compliant events)
func (c *Client) TrackAnonymous(anonymousID, event string, properties map[string]interface{}) error {
	if !c.config.Enabled {
		return nil
	}

	return c.enqueue(&Event{
		Type:        "track",
		AnonymousID: anonymousID,
		Event:       event,
		Properties:  properties,
		Timestamp:   time.Now().UTC(),
		Context:     c.defaultContext(),
	})
}

// Identify sends an identify event
func (c *Client) Identify(userID string, traits map[string]interface{}) error {
	if !c.config.Enabled {
		return nil
	}

	ctx := c.defaultContext()
	ctx.Traits = traits

	return c.enqueue(&Event{
		Type:      "identify",
		UserID:    userID,
		Timestamp: time.Now().UTC(),
		Context:   ctx,
	})
}

// Page sends a page view event
func (c *Client) Page(userID, name string, properties map[string]interface{}) error {
	if !c.config.Enabled {
		return nil
	}

	if properties == nil {
		properties = make(map[string]interface{})
	}
	properties["name"] = name

	return c.enqueue(&Event{
		Type:       "page",
		UserID:     userID,
		Properties: properties,
		Timestamp:  time.Now().UTC(),
		Context:    c.defaultContext(),
	})
}

// Group sends a group event (for tenant/organization association)
func (c *Client) Group(userID, groupID string, traits map[string]interface{}) error {
	if !c.config.Enabled {
		return nil
	}

	if traits == nil {
		traits = make(map[string]interface{})
	}
	traits["groupId"] = groupID

	ctx := c.defaultContext()
	ctx.Traits = traits

	return c.enqueue(&Event{
		Type:      "group",
		UserID:    userID,
		Timestamp: time.Now().UTC(),
		Context:   ctx,
	})
}

// enqueue adds an event to the processing queue
func (c *Client) enqueue(event *Event) error {
	select {
	case c.eventChan <- event:
		return nil
	default:
		return fmt.Errorf("event buffer full, event dropped")
	}
}

// defaultContext returns the default event context
func (c *Client) defaultContext() *EventContext {
	return &EventContext{
		App: &AppContext{
			Name:      "NexusGames DataHub",
			Version:   "1.0.0",
			Namespace: "data-hub-go",
		},
		Library: &LibraryContext{
			Name:    "data-hub-rudderstack",
			Version: "1.0.0",
		},
	}
}

// Stop gracefully stops the client
func (c *Client) Stop() error {
	if !c.config.Enabled {
		return nil
	}

	c.mu.Lock()
	if !c.running {
		c.mu.Unlock()
		return nil
	}
	c.running = false
	c.mu.Unlock()

	close(c.stopChan)
	c.wg.Wait()

	c.logger.Info("RudderStack client stopped")
	return nil
}

// IsEnabled returns whether RudderStack is enabled
func (c *Client) IsEnabled() bool {
	return c.config.Enabled
}

// Stats returns client statistics
type Stats struct {
	QueueSize int  `json:"queue_size"`
	Running   bool `json:"running"`
	Enabled   bool `json:"enabled"`
}

func (c *Client) Stats() Stats {
	c.mu.RLock()
	defer c.mu.RUnlock()

	return Stats{
		QueueSize: len(c.eventChan),
		Running:   c.running,
		Enabled:   c.config.Enabled,
	}
}

// Helper for creating a reader from JSON bytes
type jsonBodyReader struct {
	data []byte
	pos  int
}

func jsonReader(data []byte) *jsonBodyReader {
	return &jsonBodyReader{data: data}
}

func (r *jsonBodyReader) Read(p []byte) (n int, err error) {
	if r.pos >= len(r.data) {
		return 0, fmt.Errorf("EOF")
	}
	n = copy(p, r.data[r.pos:])
	r.pos += n
	return n, nil
}
