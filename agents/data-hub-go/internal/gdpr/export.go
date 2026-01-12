package gdpr

import (
	"context"
	"encoding/json"
	"fmt"
	"sync"
	"time"

	"go.uber.org/zap"
)

// ExportRequest represents a GDPR data export request (Art. 20)
type ExportRequest struct {
	ID           string            `json:"id"`
	PlayerID     string            `json:"player_id"`
	PlayerHash   string            `json:"player_hash"`
	RequestedAt  time.Time         `json:"requested_at"`
	CompletedAt  *time.Time        `json:"completed_at,omitempty"`
	Status       ExportStatus      `json:"status"`
	Format       ExportFormat      `json:"format"`
	DownloadURL  string            `json:"download_url,omitempty"`
	ExpiresAt    *time.Time        `json:"expires_at,omitempty"`
	Metadata     map[string]string `json:"metadata,omitempty"`
	Error        string            `json:"error,omitempty"`
}

// ExportStatus represents the status of an export request
type ExportStatus string

const (
	ExportStatusPending    ExportStatus = "pending"
	ExportStatusProcessing ExportStatus = "processing"
	ExportStatusCompleted  ExportStatus = "completed"
	ExportStatusFailed     ExportStatus = "failed"
	ExportStatusExpired    ExportStatus = "expired"
)

// ExportFormat represents the format of exported data
type ExportFormat string

const (
	ExportFormatJSON ExportFormat = "json"
	ExportFormatCSV  ExportFormat = "csv"
)

// ExportedData represents the data package for a player
type ExportedData struct {
	PlayerHash    string                   `json:"player_hash"`
	ExportedAt    time.Time                `json:"exported_at"`
	DataCategories []DataCategory          `json:"data_categories"`
	TotalRecords  int                      `json:"total_records"`
	DateRange     DateRange                `json:"date_range"`
}

// DataCategory represents a category of exported data
type DataCategory struct {
	Name        string                   `json:"name"`
	Description string                   `json:"description"`
	RecordCount int                      `json:"record_count"`
	Records     []map[string]interface{} `json:"records"`
}

// DateRange represents a time range
type DateRange struct {
	Start time.Time `json:"start"`
	End   time.Time `json:"end"`
}

// DataSource interface for fetching player data
type DataSource interface {
	GetPlayerData(ctx context.Context, playerHash string, start, end time.Time) ([]map[string]interface{}, error)
	GetCategoryName() string
	GetCategoryDescription() string
}

// ExportConfig holds export configuration
type ExportConfig struct {
	RateLimit      int           // Requests per minute
	ExportTTL      time.Duration // How long exports are available
	MaxRecords     int           // Maximum records per export
	StoragePath    string        // Where to store export files
}

// ExportManager handles GDPR data export requests
type ExportManager struct {
	config       ExportConfig
	processor    *Processor
	dataSources  []DataSource
	requests     map[string]*ExportRequest
	logger       *zap.Logger
	mu           sync.RWMutex
	rateLimiter  chan struct{}
}

// NewExportManager creates a new export manager
func NewExportManager(cfg ExportConfig, processor *Processor, logger *zap.Logger) *ExportManager {
	if cfg.RateLimit == 0 {
		cfg.RateLimit = 10
	}
	if cfg.ExportTTL == 0 {
		cfg.ExportTTL = 7 * 24 * time.Hour // 7 days
	}
	if cfg.MaxRecords == 0 {
		cfg.MaxRecords = 100000
	}

	return &ExportManager{
		config:      cfg,
		processor:   processor,
		dataSources: make([]DataSource, 0),
		requests:    make(map[string]*ExportRequest),
		logger:      logger,
		rateLimiter: make(chan struct{}, cfg.RateLimit),
	}
}

// RegisterDataSource adds a data source for exports
func (em *ExportManager) RegisterDataSource(source DataSource) {
	em.mu.Lock()
	defer em.mu.Unlock()
	em.dataSources = append(em.dataSources, source)
	em.logger.Info("registered export data source", zap.String("category", source.GetCategoryName()))
}

// CreateExportRequest creates a new export request
func (em *ExportManager) CreateExportRequest(playerID string, format ExportFormat) (*ExportRequest, error) {
	em.mu.Lock()
	defer em.mu.Unlock()

	// Hash the player ID for the request
	playerHash := em.processor.HashPII(playerID)

	// Generate unique request ID
	requestID := fmt.Sprintf("export_%s_%d", playerHash[:8], time.Now().UnixNano())

	request := &ExportRequest{
		ID:          requestID,
		PlayerID:    playerID,
		PlayerHash:  playerHash,
		RequestedAt: time.Now(),
		Status:      ExportStatusPending,
		Format:      format,
		Metadata:    make(map[string]string),
	}

	em.requests[requestID] = request

	em.logger.Info("created export request",
		zap.String("request_id", requestID),
		zap.String("player_hash", playerHash),
	)

	return request, nil
}

// ProcessExportRequest processes an export request
func (em *ExportManager) ProcessExportRequest(ctx context.Context, requestID string) error {
	em.mu.Lock()
	request, exists := em.requests[requestID]
	if !exists {
		em.mu.Unlock()
		return fmt.Errorf("export request not found: %s", requestID)
	}

	if request.Status != ExportStatusPending {
		em.mu.Unlock()
		return fmt.Errorf("request is not in pending status: %s", request.Status)
	}

	request.Status = ExportStatusProcessing
	em.mu.Unlock()

	// Acquire rate limit token
	select {
	case em.rateLimiter <- struct{}{}:
		defer func() { <-em.rateLimiter }()
	case <-ctx.Done():
		return ctx.Err()
	}

	// Collect data from all sources
	exportData, err := em.collectPlayerData(ctx, request.PlayerHash)
	if err != nil {
		em.setRequestFailed(requestID, err)
		return err
	}

	// Serialize the data
	data, err := em.serializeExport(exportData, request.Format)
	if err != nil {
		em.setRequestFailed(requestID, err)
		return err
	}

	// Store the export (in production, this would go to S3/storage)
	downloadURL := fmt.Sprintf("/api/v1/gdpr/exports/%s/download", requestID)
	expiresAt := time.Now().Add(em.config.ExportTTL)

	em.mu.Lock()
	request.Status = ExportStatusCompleted
	completedAt := time.Now()
	request.CompletedAt = &completedAt
	request.DownloadURL = downloadURL
	request.ExpiresAt = &expiresAt
	request.Metadata["size_bytes"] = fmt.Sprintf("%d", len(data))
	request.Metadata["record_count"] = fmt.Sprintf("%d", exportData.TotalRecords)
	em.mu.Unlock()

	em.logger.Info("export request completed",
		zap.String("request_id", requestID),
		zap.Int("records", exportData.TotalRecords),
		zap.Int("size_bytes", len(data)),
	)

	return nil
}

// collectPlayerData gathers data from all sources
func (em *ExportManager) collectPlayerData(ctx context.Context, playerHash string) (*ExportedData, error) {
	em.mu.RLock()
	sources := em.dataSources
	em.mu.RUnlock()

	// Default date range: last 2 years
	end := time.Now()
	start := end.AddDate(-2, 0, 0)

	exportData := &ExportedData{
		PlayerHash:     playerHash,
		ExportedAt:     time.Now(),
		DataCategories: make([]DataCategory, 0),
		DateRange: DateRange{
			Start: start,
			End:   end,
		},
	}

	for _, source := range sources {
		records, err := source.GetPlayerData(ctx, playerHash, start, end)
		if err != nil {
			em.logger.Warn("failed to get data from source",
				zap.String("category", source.GetCategoryName()),
				zap.Error(err),
			)
			continue
		}

		if len(records) > 0 {
			// Limit records
			if len(records) > em.config.MaxRecords {
				records = records[:em.config.MaxRecords]
			}

			category := DataCategory{
				Name:        source.GetCategoryName(),
				Description: source.GetCategoryDescription(),
				RecordCount: len(records),
				Records:     records,
			}
			exportData.DataCategories = append(exportData.DataCategories, category)
			exportData.TotalRecords += len(records)
		}
	}

	return exportData, nil
}

// serializeExport serializes export data to the requested format
func (em *ExportManager) serializeExport(data *ExportedData, format ExportFormat) ([]byte, error) {
	switch format {
	case ExportFormatJSON:
		return json.MarshalIndent(data, "", "  ")
	case ExportFormatCSV:
		// For simplicity, fall back to JSON
		// In production, implement proper CSV export
		return json.MarshalIndent(data, "", "  ")
	default:
		return nil, fmt.Errorf("unsupported export format: %s", format)
	}
}

// setRequestFailed marks a request as failed
func (em *ExportManager) setRequestFailed(requestID string, err error) {
	em.mu.Lock()
	defer em.mu.Unlock()

	if request, exists := em.requests[requestID]; exists {
		request.Status = ExportStatusFailed
		request.Error = err.Error()
	}
}

// GetExportRequest retrieves an export request
func (em *ExportManager) GetExportRequest(requestID string) (*ExportRequest, bool) {
	em.mu.RLock()
	defer em.mu.RUnlock()
	request, exists := em.requests[requestID]
	return request, exists
}

// GetPlayerExports retrieves all export requests for a player
func (em *ExportManager) GetPlayerExports(playerHash string) []*ExportRequest {
	em.mu.RLock()
	defer em.mu.RUnlock()

	var exports []*ExportRequest
	for _, request := range em.requests {
		if request.PlayerHash == playerHash {
			exports = append(exports, request)
		}
	}
	return exports
}

// CleanupExpiredExports removes expired export requests
func (em *ExportManager) CleanupExpiredExports() int {
	em.mu.Lock()
	defer em.mu.Unlock()

	now := time.Now()
	count := 0

	for id, request := range em.requests {
		if request.ExpiresAt != nil && request.ExpiresAt.Before(now) {
			request.Status = ExportStatusExpired
			delete(em.requests, id)
			count++
		}
	}

	if count > 0 {
		em.logger.Info("cleaned up expired exports", zap.Int("count", count))
	}

	return count
}

// Stats returns export statistics
func (em *ExportManager) Stats() ExportStats {
	em.mu.RLock()
	defer em.mu.RUnlock()

	stats := ExportStats{
		TotalRequests: len(em.requests),
		ByStatus:      make(map[ExportStatus]int),
	}

	for _, request := range em.requests {
		stats.ByStatus[request.Status]++
	}

	return stats
}

// ExportStats holds export statistics
type ExportStats struct {
	TotalRequests int                  `json:"total_requests"`
	ByStatus      map[ExportStatus]int `json:"by_status"`
}
