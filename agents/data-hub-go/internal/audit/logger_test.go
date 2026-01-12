package audit

import (
	"context"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/zap"
)

func newTestLogger(t *testing.T) (*Logger, error) {
	zapLogger, err := zap.NewDevelopment()
	require.NoError(t, err)

	return NewLogger(LoggerConfig{
		ServiceName:   "test-service",
		BufferSize:    100,
		FlushInterval: 100 * time.Millisecond,
		EnableConsole: false,
		EnableFile:    false,
	}, zapLogger)
}

func TestNewLogger(t *testing.T) {
	logger, err := newTestLogger(t)
	require.NoError(t, err)
	require.NotNil(t, logger)

	assert.Equal(t, "test-service", logger.config.ServiceName)
	assert.Equal(t, 100, logger.config.BufferSize)
	assert.False(t, logger.running)
}

func TestLogger_StartStop(t *testing.T) {
	logger, err := newTestLogger(t)
	require.NoError(t, err)

	// Start the logger
	err = logger.Start()
	require.NoError(t, err)
	assert.True(t, logger.IsRunning())

	// Starting again should fail
	err = logger.Start()
	assert.Error(t, err)

	// Stop the logger
	err = logger.Stop()
	require.NoError(t, err)
	assert.False(t, logger.IsRunning())

	// Stopping again should be safe
	err = logger.Stop()
	assert.NoError(t, err)
}

func TestLogger_Log(t *testing.T) {
	logger, err := newTestLogger(t)
	require.NoError(t, err)

	err = logger.Start()
	require.NoError(t, err)
	defer logger.Stop()

	// Log an entry
	ctx := context.Background()
	logger.Log(ctx, "test_action", "actor-123", ActorTypeUser, "resource-456", "test_resource", map[string]interface{}{
		"key": "value",
	}, true, "")

	// Give time for the entry to be processed
	time.Sleep(200 * time.Millisecond)

	stats := logger.Stats()
	assert.Equal(t, uint64(1), stats.TotalLogged)
}

func TestLogger_LogAccess(t *testing.T) {
	logger, err := newTestLogger(t)
	require.NoError(t, err)

	err = logger.Start()
	require.NoError(t, err)
	defer logger.Stop()

	ctx := context.Background()
	logger.LogAccess(ctx, "resource-123", "read", map[string]interface{}{
		"field": "value",
	})

	time.Sleep(200 * time.Millisecond)

	stats := logger.Stats()
	assert.Equal(t, uint64(1), stats.TotalLogged)
}

func TestLogger_LogDataExport(t *testing.T) {
	logger, err := newTestLogger(t)
	require.NoError(t, err)

	err = logger.Start()
	require.NoError(t, err)
	defer logger.Stop()

	ctx := context.Background()
	logger.LogDataExport(ctx, "admin-1", "player-123", true, "")

	time.Sleep(200 * time.Millisecond)

	stats := logger.Stats()
	assert.Equal(t, uint64(1), stats.TotalLogged)
}

func TestLogger_LogDataDeletion(t *testing.T) {
	logger, err := newTestLogger(t)
	require.NoError(t, err)

	err = logger.Start()
	require.NoError(t, err)
	defer logger.Stop()

	ctx := context.Background()
	logger.LogDataDeletion(ctx, "admin-1", "player-123", 150, true, "")

	time.Sleep(200 * time.Millisecond)

	stats := logger.Stats()
	assert.Equal(t, uint64(1), stats.TotalLogged)
}

func TestLogger_LogRetention(t *testing.T) {
	logger, err := newTestLogger(t)
	require.NoError(t, err)

	err = logger.Start()
	require.NoError(t, err)
	defer logger.Stop()

	ctx := context.Background()
	logger.LogRetention(ctx, "event_data", 5000, true, "")

	time.Sleep(200 * time.Millisecond)

	stats := logger.Stats()
	assert.Equal(t, uint64(1), stats.TotalLogged)
}

func TestLogger_LogConfigChange(t *testing.T) {
	logger, err := newTestLogger(t)
	require.NoError(t, err)

	err = logger.Start()
	require.NoError(t, err)
	defer logger.Stop()

	ctx := context.Background()
	logger.LogConfigChange(ctx, "admin-1", "max_connections", 100, 200)

	time.Sleep(200 * time.Millisecond)

	stats := logger.Stats()
	assert.Equal(t, uint64(1), stats.TotalLogged)
}

func TestLogger_GenerateChecksum(t *testing.T) {
	logger, err := newTestLogger(t)
	require.NoError(t, err)

	entry := &AuditEntry{
		ID:           "test-id-123",
		Timestamp:    time.Now(),
		Action:       "test_action",
		ActorID:      "actor-123",
		ResourceID:   "resource-456",
		ServiceName:  "test-service",
		Success:      true,
	}

	checksum := logger.generateChecksum(entry)
	assert.NotEmpty(t, checksum)
	assert.Len(t, checksum, 16)

	// Same entry should produce same checksum
	checksum2 := logger.generateChecksum(entry)
	assert.Equal(t, checksum, checksum2)
}

func TestLogger_VerifyChecksum(t *testing.T) {
	logger, err := newTestLogger(t)
	require.NoError(t, err)

	entry := &AuditEntry{
		ID:           "test-id-123",
		Timestamp:    time.Now(),
		Action:       "test_action",
		ActorID:      "actor-123",
		ResourceID:   "resource-456",
		ServiceName:  "test-service",
		Success:      true,
	}

	// Generate valid checksum
	entry.Checksum = logger.generateChecksum(entry)
	assert.True(t, logger.VerifyChecksum(entry))

	// Tamper with the entry
	entry.Success = false
	assert.False(t, logger.VerifyChecksum(entry))
}

func TestLogger_WithIP(t *testing.T) {
	ctx := context.Background()
	ip := "192.168.1.1"

	ctxWithIP := WithIP(ctx, ip)

	// Verify IP is in context
	retrievedIP := ctxWithIP.Value(ipContextKey)
	assert.Equal(t, ip, retrievedIP)
}

func TestLogger_Concurrency(t *testing.T) {
	logger, err := newTestLogger(t)
	require.NoError(t, err)

	// Use larger buffer for concurrent test
	logger.config.BufferSize = 10000
	logger.entries = make(chan *AuditEntry, 10000)

	err = logger.Start()
	require.NoError(t, err)
	defer logger.Stop()

	// Spawn multiple goroutines to log concurrently
	var wg sync.WaitGroup
	numGoroutines := 10
	logsPerGoroutine := 100

	for i := 0; i < numGoroutines; i++ {
		wg.Add(1)
		go func(goroutineID int) {
			defer wg.Done()
			ctx := context.Background()
			for j := 0; j < logsPerGoroutine; j++ {
				logger.LogAccess(ctx, "resource", "read", map[string]interface{}{
					"goroutine": goroutineID,
					"iteration": j,
				})
			}
		}(i)
	}

	wg.Wait()

	// Give time for all entries to be processed
	time.Sleep(500 * time.Millisecond)

	stats := logger.Stats()
	assert.Equal(t, uint64(numGoroutines*logsPerGoroutine), stats.TotalLogged)
}

func TestLogger_BufferFull(t *testing.T) {
	zapLogger, err := zap.NewDevelopment()
	require.NoError(t, err)

	// Create logger with tiny buffer
	logger, err := NewLogger(LoggerConfig{
		ServiceName:   "test-service",
		BufferSize:    1, // Very small buffer
		FlushInterval: 1 * time.Hour, // Long interval so buffer fills up
		EnableConsole: false,
		EnableFile:    false,
	}, zapLogger)
	require.NoError(t, err)

	err = logger.Start()
	require.NoError(t, err)
	defer logger.Stop()

	ctx := context.Background()

	// Log multiple entries to overflow the buffer
	for i := 0; i < 10; i++ {
		logger.Log(ctx, "test_action", "actor", ActorTypeUser, "resource", "type", nil, true, "")
	}

	// Should not panic or hang - just drops entries
	time.Sleep(100 * time.Millisecond)
}

func TestAuditEntry_Fields(t *testing.T) {
	now := time.Now()
	entry := AuditEntry{
		ID:           "entry-123",
		Timestamp:    now,
		Action:       "data_access",
		ActorID:      "user-456",
		ActorType:    ActorTypeUser,
		ResourceID:   "resource-789",
		ResourceType: "event",
		Details: map[string]interface{}{
			"key": "value",
		},
		IPAddress:    "192.168.1.1",
		ServiceName:  "data-hub",
		Success:      true,
		ErrorMessage: "",
		Checksum:     "abc123",
	}

	assert.Equal(t, "entry-123", entry.ID)
	assert.Equal(t, now, entry.Timestamp)
	assert.Equal(t, "data_access", entry.Action)
	assert.Equal(t, "user-456", entry.ActorID)
	assert.Equal(t, ActorTypeUser, entry.ActorType)
	assert.Equal(t, "resource-789", entry.ResourceID)
	assert.Equal(t, "event", entry.ResourceType)
	assert.Equal(t, "value", entry.Details["key"])
	assert.Equal(t, "192.168.1.1", entry.IPAddress)
	assert.Equal(t, "data-hub", entry.ServiceName)
	assert.True(t, entry.Success)
	assert.Empty(t, entry.ErrorMessage)
	assert.Equal(t, "abc123", entry.Checksum)
}

func TestActorTypes(t *testing.T) {
	assert.Equal(t, ActorType("system"), ActorTypeSystem)
	assert.Equal(t, ActorType("user"), ActorTypeUser)
	assert.Equal(t, ActorType("service"), ActorTypeService)
	assert.Equal(t, ActorType("admin"), ActorTypeAdmin)
	assert.Equal(t, ActorType("scheduler"), ActorTypeScheduler)
}

func TestAuditActions(t *testing.T) {
	assert.Equal(t, AuditAction("data_access"), ActionDataAccess)
	assert.Equal(t, AuditAction("data_create"), ActionDataCreate)
	assert.Equal(t, AuditAction("data_update"), ActionDataUpdate)
	assert.Equal(t, AuditAction("data_delete"), ActionDataDelete)
	assert.Equal(t, AuditAction("data_export"), ActionDataExport)
	assert.Equal(t, AuditAction("event_processed"), ActionEventProcess)
	assert.Equal(t, AuditAction("retention_run"), ActionRetentionRun)
	assert.Equal(t, AuditAction("config_change"), ActionConfigChange)
}

func TestLogger_Stats(t *testing.T) {
	logger, err := newTestLogger(t)
	require.NoError(t, err)

	stats := logger.Stats()
	assert.False(t, stats.Running)
	assert.Equal(t, 0, stats.BufferSize)
	assert.Equal(t, 100, stats.BufferMax)
	assert.Equal(t, uint64(0), stats.TotalLogged)

	err = logger.Start()
	require.NoError(t, err)
	defer logger.Stop()

	stats = logger.Stats()
	assert.True(t, stats.Running)
}

func BenchmarkLogger_Log(b *testing.B) {
	zapLogger, _ := zap.NewDevelopment()
	logger, _ := NewLogger(LoggerConfig{
		ServiceName:   "benchmark-service",
		BufferSize:    100000,
		FlushInterval: 1 * time.Second,
		EnableConsole: false,
		EnableFile:    false,
	}, zapLogger)

	logger.Start()
	defer logger.Stop()

	ctx := context.Background()
	details := map[string]interface{}{
		"key": "value",
	}

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		logger.Log(ctx, "test_action", "actor", ActorTypeUser, "resource", "type", details, true, "")
	}
}

func BenchmarkLogger_GenerateChecksum(b *testing.B) {
	zapLogger, _ := zap.NewDevelopment()
	logger, _ := NewLogger(LoggerConfig{
		ServiceName: "benchmark-service",
	}, zapLogger)

	entry := &AuditEntry{
		ID:          "benchmark-id",
		Timestamp:   time.Now(),
		Action:      "test_action",
		ActorID:     "actor-123",
		ResourceID:  "resource-456",
		ServiceName: "test-service",
		Success:     true,
	}

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		logger.generateChecksum(entry)
	}
}
