package schemaregistry

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"sync"
	"time"

	"go.uber.org/zap"
)

// Client wraps Confluent Schema Registry operations
type Client struct {
	baseURL    string
	httpClient *http.Client
	logger     *zap.Logger
	config     Config
	cache      *schemaCache
	mu         sync.RWMutex
}

// Config holds Schema Registry configuration
type Config struct {
	URL           string
	Username      string
	Password      string
	Timeout       time.Duration
	CacheTTL      time.Duration
	Enabled       bool
}

// Schema represents a schema in the registry
type Schema struct {
	Subject    string `json:"subject"`
	Version    int    `json:"version"`
	ID         int    `json:"id"`
	SchemaType string `json:"schemaType,omitempty"`
	Schema     string `json:"schema"`
}

// SchemaReference represents a schema reference
type SchemaReference struct {
	Name    string `json:"name"`
	Subject string `json:"subject"`
	Version int    `json:"version"`
}

// Compatibility represents schema compatibility levels
type Compatibility string

const (
	CompatibilityNone           Compatibility = "NONE"
	CompatibilityBackward       Compatibility = "BACKWARD"
	CompatibilityBackwardTransitive Compatibility = "BACKWARD_TRANSITIVE"
	CompatibilityForward        Compatibility = "FORWARD"
	CompatibilityForwardTransitive Compatibility = "FORWARD_TRANSITIVE"
	CompatibilityFull           Compatibility = "FULL"
	CompatibilityFullTransitive Compatibility = "FULL_TRANSITIVE"
)

// schemaCache caches schemas locally
type schemaCache struct {
	schemas map[string]*cachedSchema
	mu      sync.RWMutex
	ttl     time.Duration
}

type cachedSchema struct {
	schema    *Schema
	expiresAt time.Time
}

// DefaultConfig returns default Schema Registry configuration
func DefaultConfig() Config {
	return Config{
		URL:      "http://localhost:8081",
		Timeout:  10 * time.Second,
		CacheTTL: 5 * time.Minute,
		Enabled:  false,
	}
}

// NewClient creates a new Schema Registry client
func NewClient(cfg Config, logger *zap.Logger) (*Client, error) {
	if !cfg.Enabled {
		logger.Info("Schema Registry integration disabled")
		return &Client{config: cfg, logger: logger}, nil
	}

	if cfg.URL == "" {
		return nil, fmt.Errorf("Schema Registry URL is required")
	}

	client := &Client{
		baseURL: cfg.URL,
		httpClient: &http.Client{
			Timeout: cfg.Timeout,
		},
		logger: logger,
		config: cfg,
		cache: &schemaCache{
			schemas: make(map[string]*cachedSchema),
			ttl:     cfg.CacheTTL,
		},
	}

	return client, nil
}

// RegisterSchema registers a new schema for a subject
func (c *Client) RegisterSchema(ctx context.Context, subject string, schema string, schemaType string) (int, error) {
	if !c.config.Enabled {
		return 0, nil
	}

	url := fmt.Sprintf("%s/subjects/%s/versions", c.baseURL, subject)

	payload := map[string]string{
		"schema":     schema,
		"schemaType": schemaType,
	}

	data, err := json.Marshal(payload)
	if err != nil {
		return 0, fmt.Errorf("marshal payload: %w", err)
	}

	req, err := http.NewRequestWithContext(ctx, "POST", url, jsonReader(data))
	if err != nil {
		return 0, fmt.Errorf("create request: %w", err)
	}

	req.Header.Set("Content-Type", "application/vnd.schemaregistry.v1+json")
	c.setAuth(req)

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return 0, fmt.Errorf("http request: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		return 0, fmt.Errorf("unexpected status %d: %s", resp.StatusCode, string(body))
	}

	var result struct {
		ID int `json:"id"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return 0, fmt.Errorf("decode response: %w", err)
	}

	c.logger.Info("schema registered",
		zap.String("subject", subject),
		zap.Int("id", result.ID),
	)

	return result.ID, nil
}

// GetSchema retrieves a schema by subject and version
func (c *Client) GetSchema(ctx context.Context, subject string, version int) (*Schema, error) {
	if !c.config.Enabled {
		return nil, nil
	}

	cacheKey := fmt.Sprintf("%s-v%d", subject, version)

	// Check cache first
	if cached := c.cache.get(cacheKey); cached != nil {
		return cached, nil
	}

	url := fmt.Sprintf("%s/subjects/%s/versions/%d", c.baseURL, subject, version)

	req, err := http.NewRequestWithContext(ctx, "GET", url, nil)
	if err != nil {
		return nil, fmt.Errorf("create request: %w", err)
	}

	req.Header.Set("Accept", "application/vnd.schemaregistry.v1+json")
	c.setAuth(req)

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("http request: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusNotFound {
		return nil, fmt.Errorf("schema not found: %s version %d", subject, version)
	}

	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("unexpected status %d: %s", resp.StatusCode, string(body))
	}

	var schema Schema
	if err := json.NewDecoder(resp.Body).Decode(&schema); err != nil {
		return nil, fmt.Errorf("decode response: %w", err)
	}

	// Cache the schema
	c.cache.set(cacheKey, &schema)

	return &schema, nil
}

// GetLatestSchema retrieves the latest schema for a subject
func (c *Client) GetLatestSchema(ctx context.Context, subject string) (*Schema, error) {
	if !c.config.Enabled {
		return nil, nil
	}

	cacheKey := fmt.Sprintf("%s-latest", subject)

	// Check cache (shorter TTL for latest)
	if cached := c.cache.get(cacheKey); cached != nil {
		return cached, nil
	}

	url := fmt.Sprintf("%s/subjects/%s/versions/latest", c.baseURL, subject)

	req, err := http.NewRequestWithContext(ctx, "GET", url, nil)
	if err != nil {
		return nil, fmt.Errorf("create request: %w", err)
	}

	req.Header.Set("Accept", "application/vnd.schemaregistry.v1+json")
	c.setAuth(req)

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("http request: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusNotFound {
		return nil, fmt.Errorf("subject not found: %s", subject)
	}

	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("unexpected status %d: %s", resp.StatusCode, string(body))
	}

	var schema Schema
	if err := json.NewDecoder(resp.Body).Decode(&schema); err != nil {
		return nil, fmt.Errorf("decode response: %w", err)
	}

	// Cache with shorter TTL for latest
	c.cache.set(cacheKey, &schema)

	return &schema, nil
}

// GetSchemaByID retrieves a schema by its global ID
func (c *Client) GetSchemaByID(ctx context.Context, id int) (string, error) {
	if !c.config.Enabled {
		return "", nil
	}

	cacheKey := fmt.Sprintf("id-%d", id)

	// Check cache first
	if cached := c.cache.get(cacheKey); cached != nil {
		return cached.Schema, nil
	}

	url := fmt.Sprintf("%s/schemas/ids/%d", c.baseURL, id)

	req, err := http.NewRequestWithContext(ctx, "GET", url, nil)
	if err != nil {
		return "", fmt.Errorf("create request: %w", err)
	}

	req.Header.Set("Accept", "application/vnd.schemaregistry.v1+json")
	c.setAuth(req)

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return "", fmt.Errorf("http request: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusNotFound {
		return "", fmt.Errorf("schema ID not found: %d", id)
	}

	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		return "", fmt.Errorf("unexpected status %d: %s", resp.StatusCode, string(body))
	}

	var result struct {
		Schema string `json:"schema"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return "", fmt.Errorf("decode response: %w", err)
	}

	// Cache the schema
	c.cache.set(cacheKey, &Schema{ID: id, Schema: result.Schema})

	return result.Schema, nil
}

// CheckCompatibility checks if a schema is compatible with a subject
func (c *Client) CheckCompatibility(ctx context.Context, subject string, schema string, schemaType string) (bool, error) {
	if !c.config.Enabled {
		return true, nil
	}

	url := fmt.Sprintf("%s/compatibility/subjects/%s/versions/latest", c.baseURL, subject)

	payload := map[string]string{
		"schema":     schema,
		"schemaType": schemaType,
	}

	data, err := json.Marshal(payload)
	if err != nil {
		return false, fmt.Errorf("marshal payload: %w", err)
	}

	req, err := http.NewRequestWithContext(ctx, "POST", url, jsonReader(data))
	if err != nil {
		return false, fmt.Errorf("create request: %w", err)
	}

	req.Header.Set("Content-Type", "application/vnd.schemaregistry.v1+json")
	c.setAuth(req)

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return false, fmt.Errorf("http request: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusNotFound {
		// No existing schema, so it's compatible
		return true, nil
	}

	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		return false, fmt.Errorf("unexpected status %d: %s", resp.StatusCode, string(body))
	}

	var result struct {
		IsCompatible bool `json:"is_compatible"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return false, fmt.Errorf("decode response: %w", err)
	}

	return result.IsCompatible, nil
}

// SetCompatibility sets the compatibility level for a subject
func (c *Client) SetCompatibility(ctx context.Context, subject string, level Compatibility) error {
	if !c.config.Enabled {
		return nil
	}

	url := fmt.Sprintf("%s/config/%s", c.baseURL, subject)

	payload := map[string]string{
		"compatibility": string(level),
	}

	data, err := json.Marshal(payload)
	if err != nil {
		return fmt.Errorf("marshal payload: %w", err)
	}

	req, err := http.NewRequestWithContext(ctx, "PUT", url, jsonReader(data))
	if err != nil {
		return fmt.Errorf("create request: %w", err)
	}

	req.Header.Set("Content-Type", "application/vnd.schemaregistry.v1+json")
	c.setAuth(req)

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("http request: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("unexpected status %d: %s", resp.StatusCode, string(body))
	}

	c.logger.Info("compatibility level set",
		zap.String("subject", subject),
		zap.String("level", string(level)),
	)

	return nil
}

// GetSubjects returns all registered subjects
func (c *Client) GetSubjects(ctx context.Context) ([]string, error) {
	if !c.config.Enabled {
		return nil, nil
	}

	url := fmt.Sprintf("%s/subjects", c.baseURL)

	req, err := http.NewRequestWithContext(ctx, "GET", url, nil)
	if err != nil {
		return nil, fmt.Errorf("create request: %w", err)
	}

	req.Header.Set("Accept", "application/vnd.schemaregistry.v1+json")
	c.setAuth(req)

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("http request: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("unexpected status %d: %s", resp.StatusCode, string(body))
	}

	var subjects []string
	if err := json.NewDecoder(resp.Body).Decode(&subjects); err != nil {
		return nil, fmt.Errorf("decode response: %w", err)
	}

	return subjects, nil
}

// GetVersions returns all versions for a subject
func (c *Client) GetVersions(ctx context.Context, subject string) ([]int, error) {
	if !c.config.Enabled {
		return nil, nil
	}

	url := fmt.Sprintf("%s/subjects/%s/versions", c.baseURL, subject)

	req, err := http.NewRequestWithContext(ctx, "GET", url, nil)
	if err != nil {
		return nil, fmt.Errorf("create request: %w", err)
	}

	req.Header.Set("Accept", "application/vnd.schemaregistry.v1+json")
	c.setAuth(req)

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("http request: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusNotFound {
		return nil, fmt.Errorf("subject not found: %s", subject)
	}

	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("unexpected status %d: %s", resp.StatusCode, string(body))
	}

	var versions []int
	if err := json.NewDecoder(resp.Body).Decode(&versions); err != nil {
		return nil, fmt.Errorf("decode response: %w", err)
	}

	return versions, nil
}

// setAuth sets authentication headers if configured
func (c *Client) setAuth(req *http.Request) {
	if c.config.Username != "" && c.config.Password != "" {
		req.SetBasicAuth(c.config.Username, c.config.Password)
	}
}

// IsEnabled returns whether Schema Registry is enabled
func (c *Client) IsEnabled() bool {
	return c.config.Enabled
}

// Health checks if Schema Registry is healthy
func (c *Client) Health(ctx context.Context) error {
	if !c.config.Enabled {
		return nil
	}

	url := fmt.Sprintf("%s/subjects", c.baseURL)

	req, err := http.NewRequestWithContext(ctx, "GET", url, nil)
	if err != nil {
		return fmt.Errorf("create request: %w", err)
	}

	c.setAuth(req)

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("health check failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("unhealthy status: %d", resp.StatusCode)
	}

	return nil
}

// Cache methods
func (sc *schemaCache) get(key string) *Schema {
	sc.mu.RLock()
	defer sc.mu.RUnlock()

	cached, ok := sc.schemas[key]
	if !ok || time.Now().After(cached.expiresAt) {
		return nil
	}
	return cached.schema
}

func (sc *schemaCache) set(key string, schema *Schema) {
	sc.mu.Lock()
	defer sc.mu.Unlock()

	sc.schemas[key] = &cachedSchema{
		schema:    schema,
		expiresAt: time.Now().Add(sc.ttl),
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
		return 0, io.EOF
	}
	n = copy(p, r.data[r.pos:])
	r.pos += n
	return n, nil
}
