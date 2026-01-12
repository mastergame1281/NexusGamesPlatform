package audit

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"sync"
	"time"

	"go.uber.org/zap"
)

// AuditEntry represents an immutable audit log entry
type AuditEntry struct {
	ID           string                 `json:"id"`
	Timestamp    time.Time              `json:"timestamp"`
	Action       string                 `json:"action"`
	ActorID      string                 `json:"actor_id"`
	ActorType    ActorType              `json:"actor_type"`
	ResourceID   string                 `json:"resource_id"`
	ResourceType string                 `json:"resource_type"`
	Details      map[string]interface{} `json:"details,omitempty"`
	IPAddress    string                 `json:"ip_address,omitempty"`
	ServiceName  string                 `json:"service_name"`
	Success      bool                   `json:"success"`
	ErrorMessage string                 `json:"error_message,omitempty"`
	Checksum     string                 `json:"checksum"`
}

// ActorType represents the type of actor performing the action
type ActorType string

const (
	ActorTypeSystem    ActorType = "system"
	ActorTypeUser      ActorType = "user"
	ActorTypeService   ActorType = "service"
	ActorTypeAdmin     ActorType = "admin"
	ActorTypeScheduler ActorType = "scheduler"
)

// AuditAction represents common audit actions
type AuditAction string

const (
	ActionDataAccess    AuditAction = "data_access"
	ActionDataCreate    AuditAction = "data_create"
	ActionDataUpdate    AuditAction = "data_update"
	ActionDataDelete    AuditAction = "data_delete"
	ActionDataExport    AuditAction = "data_export"
	ActionEventProcess  AuditAction = "event_processed"
	ActionRetentionRun  AuditAction = "retention_run"
	ActionConfigChange  AuditAction = "config_change"
	ActionAuthentication AuditAction = "authentication"
	ActionAuthorization AuditAction = "authorization"
)

// LoggerConfig holds audit logger configuration
type LoggerConfig struct {
	ServiceName    string
	OutputPath     string
	BufferSize     int
	FlushInterval  time.Duration
	EnableConsole  bool
	EnableFile     bool
}

// Logger provides immutable audit trail functionality
type Logger struct {
	config      LoggerConfig
	entries     chan *AuditEntry
	file        *os.File
	zapLogger   *zap.Logger
	counter     uint64
	mu          sync.RWMutex
	stopChan    chan struct{}
	wg          sync.WaitGroup
	running     bool
}

// NewLogger creates a new audit logger
func NewLogger(cfg LoggerConfig, zapLogger *zap.Logger) (*Logger, error) {
	if cfg.BufferSize == 0 {
		cfg.BufferSize = 10000
	}
	if cfg.FlushInterval == 0 {
		cfg.FlushInterval = 1 * time.Second
	}
	if cfg.ServiceName == "" {
		cfg.ServiceName = "data-hub"
	}

	logger := &Logger{
		config:    cfg,
		entries:   make(chan *AuditEntry, cfg.BufferSize),
		zapLogger: zapLogger,
		stopChan:  make(chan struct{}),
	}

	// Open file if enabled
	if cfg.EnableFile && cfg.OutputPath != "" {
		file, err := os.OpenFile(cfg.OutputPath, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0644)
		if err != nil {
			return nil, fmt.Errorf("failed to open audit file: %w", err)
		}
		logger.file = file
	}

	return logger, nil
}

// Start begins the audit logger background processing
func (l *Logger) Start() error {
	l.mu.Lock()
	if l.running {
		l.mu.Unlock()
		return fmt.Errorf("audit logger is already running")
	}
	l.running = true
	l.mu.Unlock()

	l.wg.Add(1)
	go l.processLoop()

	l.zapLogger.Info("audit logger started",
		zap.String("service", l.config.ServiceName),
		zap.Bool("file_enabled", l.config.EnableFile),
	)

	return nil
}

// processLoop processes audit entries from the channel
func (l *Logger) processLoop() {
	defer l.wg.Done()

	ticker := time.NewTicker(l.config.FlushInterval)
	defer ticker.Stop()

	var batch []*AuditEntry

	for {
		select {
		case entry := <-l.entries:
			batch = append(batch, entry)
			if len(batch) >= 100 {
				l.writeBatch(batch)
				batch = batch[:0]
			}
		case <-ticker.C:
			if len(batch) > 0 {
				l.writeBatch(batch)
				batch = batch[:0]
			}
		case <-l.stopChan:
			// Drain remaining entries
			for {
				select {
				case entry := <-l.entries:
					batch = append(batch, entry)
				default:
					if len(batch) > 0 {
						l.writeBatch(batch)
					}
					return
				}
			}
		}
	}
}

// writeBatch writes a batch of entries
func (l *Logger) writeBatch(entries []*AuditEntry) {
	for _, entry := range entries {
		l.writeEntry(entry)
	}

	// Sync file if enabled
	if l.file != nil {
		l.file.Sync()
	}
}

// writeEntry writes a single entry
func (l *Logger) writeEntry(entry *AuditEntry) {
	data, err := json.Marshal(entry)
	if err != nil {
		l.zapLogger.Error("failed to marshal audit entry", zap.Error(err))
		return
	}

	// Write to file
	if l.file != nil {
		l.file.Write(append(data, '\n'))
	}

	// Write to console/zap
	if l.config.EnableConsole {
		l.zapLogger.Info("audit",
			zap.String("id", entry.ID),
			zap.String("action", entry.Action),
			zap.String("actor_id", entry.ActorID),
			zap.String("resource_id", entry.ResourceID),
			zap.Bool("success", entry.Success),
		)
	}
}

// Log creates and queues an audit entry
func (l *Logger) Log(ctx context.Context, action string, actorID string, actorType ActorType, resourceID, resourceType string, details map[string]interface{}, success bool, errorMsg string) {
	l.mu.Lock()
	l.counter++
	entryID := fmt.Sprintf("%s_%d_%d", l.config.ServiceName, time.Now().UnixNano(), l.counter)
	l.mu.Unlock()

	entry := &AuditEntry{
		ID:           entryID,
		Timestamp:    time.Now().UTC(),
		Action:       action,
		ActorID:      actorID,
		ActorType:    actorType,
		ResourceID:   resourceID,
		ResourceType: resourceType,
		Details:      details,
		ServiceName:  l.config.ServiceName,
		Success:      success,
		ErrorMessage: errorMsg,
	}

	// Extract IP from context if available
	if ip := getIPFromContext(ctx); ip != "" {
		entry.IPAddress = ip
	}

	// Generate checksum for immutability verification
	entry.Checksum = l.generateChecksum(entry)

	// Non-blocking send
	select {
	case l.entries <- entry:
	default:
		l.zapLogger.Warn("audit buffer full, dropping entry",
			zap.String("action", action),
			zap.String("actor_id", actorID),
		)
	}
}

// LogAccess logs a data access event
func (l *Logger) LogAccess(ctx context.Context, resourceID string, action string, details map[string]interface{}) {
	l.Log(ctx, action, "system", ActorTypeSystem, resourceID, "event", details, true, "")
}

// LogDataExport logs a GDPR data export
func (l *Logger) LogDataExport(ctx context.Context, actorID, playerID string, success bool, errorMsg string) {
	l.Log(ctx, string(ActionDataExport), actorID, ActorTypeUser, playerID, "player_data", nil, success, errorMsg)
}

// LogDataDeletion logs a GDPR data deletion
func (l *Logger) LogDataDeletion(ctx context.Context, actorID, playerID string, recordsDeleted int64, success bool, errorMsg string) {
	details := map[string]interface{}{
		"records_deleted": recordsDeleted,
	}
	l.Log(ctx, string(ActionDataDelete), actorID, ActorTypeUser, playerID, "player_data", details, success, errorMsg)
}

// LogRetention logs a retention policy execution
func (l *Logger) LogRetention(ctx context.Context, policyName string, recordsDeleted int64, success bool, errorMsg string) {
	details := map[string]interface{}{
		"policy":          policyName,
		"records_deleted": recordsDeleted,
	}
	l.Log(ctx, string(ActionRetentionRun), "retention_scheduler", ActorTypeScheduler, policyName, "retention_policy", details, success, errorMsg)
}

// LogConfigChange logs a configuration change
func (l *Logger) LogConfigChange(ctx context.Context, actorID, configKey string, oldValue, newValue interface{}) {
	details := map[string]interface{}{
		"config_key": configKey,
		"old_value":  oldValue,
		"new_value":  newValue,
	}
	l.Log(ctx, string(ActionConfigChange), actorID, ActorTypeAdmin, configKey, "config", details, true, "")
}

// generateChecksum creates a checksum for entry integrity
func (l *Logger) generateChecksum(entry *AuditEntry) string {
	// Simple checksum based on critical fields
	data := fmt.Sprintf("%s|%s|%s|%s|%s|%s|%v",
		entry.ID,
		entry.Timestamp.Format(time.RFC3339Nano),
		entry.Action,
		entry.ActorID,
		entry.ResourceID,
		entry.ServiceName,
		entry.Success,
	)

	// Use simple hash for demo; in production use SHA256
	var sum uint64
	for _, b := range []byte(data) {
		sum = sum*31 + uint64(b)
	}
	return fmt.Sprintf("%016x", sum)
}

// VerifyChecksum verifies an entry's checksum
func (l *Logger) VerifyChecksum(entry *AuditEntry) bool {
	expected := l.generateChecksum(entry)
	return entry.Checksum == expected
}

// Stop gracefully stops the audit logger
func (l *Logger) Stop() error {
	l.mu.Lock()
	if !l.running {
		l.mu.Unlock()
		return nil
	}
	l.running = false
	l.mu.Unlock()

	close(l.stopChan)
	l.wg.Wait()

	if l.file != nil {
		l.file.Sync()
		l.file.Close()
	}

	l.zapLogger.Info("audit logger stopped")
	return nil
}

// IsRunning returns whether the logger is running
func (l *Logger) IsRunning() bool {
	l.mu.RLock()
	defer l.mu.RUnlock()
	return l.running
}

// Stats returns logger statistics
func (l *Logger) Stats() LoggerStats {
	l.mu.RLock()
	defer l.mu.RUnlock()

	return LoggerStats{
		Running:     l.running,
		BufferSize:  len(l.entries),
		BufferMax:   l.config.BufferSize,
		TotalLogged: l.counter,
	}
}

// LoggerStats holds logger statistics
type LoggerStats struct {
	Running     bool   `json:"running"`
	BufferSize  int    `json:"buffer_size"`
	BufferMax   int    `json:"buffer_max"`
	TotalLogged uint64 `json:"total_logged"`
}

// Context key for IP address
type contextKey string

const ipContextKey contextKey = "client_ip"

// getIPFromContext extracts IP address from context
func getIPFromContext(ctx context.Context) string {
	if ip, ok := ctx.Value(ipContextKey).(string); ok {
		return ip
	}
	return ""
}

// WithIP adds an IP address to the context
func WithIP(ctx context.Context, ip string) context.Context {
	return context.WithValue(ctx, ipContextKey, ip)
}

// QueryOptions for filtering audit logs
type QueryOptions struct {
	StartTime    time.Time
	EndTime      time.Time
	ActorID      string
	Action       string
	ResourceID   string
	ResourceType string
	Limit        int
	Offset       int
}

// AuditStore interface for persisting and querying audit logs
type AuditStore interface {
	Store(entry *AuditEntry) error
	Query(opts QueryOptions) ([]*AuditEntry, error)
	Count(opts QueryOptions) (int64, error)
}
