package gdpr

import (
	"context"
	"fmt"
	"sync"
	"time"

	"go.uber.org/zap"
)

// RetentionPolicy defines data retention rules
type RetentionPolicy struct {
	Name           string
	DataType       string
	RetentionDays  int
	DeleteAfter    time.Duration
	Enabled        bool
	LastRun        time.Time
	DeletedCount   int64
}

// RetentionConfig holds retention configuration
type RetentionConfig struct {
	DefaultRetentionPeriod time.Duration
	AuditRetentionPeriod   time.Duration
	CheckInterval          time.Duration
	BatchSize              int
	DryRun                 bool
}

// DataStore interface for retention operations
type DataStore interface {
	DeleteOlderThan(ctx context.Context, before time.Time) (int64, error)
}

// RetentionManager manages data retention policies
type RetentionManager struct {
	config     RetentionConfig
	policies   map[string]*RetentionPolicy
	dataStores map[string]DataStore
	logger     *zap.Logger
	mu         sync.RWMutex
	stopChan   chan struct{}
	wg         sync.WaitGroup
	running    bool
}

// NewRetentionManager creates a new retention manager
func NewRetentionManager(cfg RetentionConfig, logger *zap.Logger) *RetentionManager {
	if cfg.CheckInterval == 0 {
		cfg.CheckInterval = 24 * time.Hour
	}
	if cfg.BatchSize == 0 {
		cfg.BatchSize = 10000
	}

	return &RetentionManager{
		config:     cfg,
		policies:   make(map[string]*RetentionPolicy),
		dataStores: make(map[string]DataStore),
		logger:     logger,
		stopChan:   make(chan struct{}),
	}
}

// AddPolicy adds a retention policy
func (rm *RetentionManager) AddPolicy(policy *RetentionPolicy) {
	rm.mu.Lock()
	defer rm.mu.Unlock()
	rm.policies[policy.Name] = policy
	rm.logger.Info("added retention policy",
		zap.String("name", policy.Name),
		zap.Int("retention_days", policy.RetentionDays),
	)
}

// RegisterDataStore registers a data store for retention
func (rm *RetentionManager) RegisterDataStore(name string, store DataStore) {
	rm.mu.Lock()
	defer rm.mu.Unlock()
	rm.dataStores[name] = store
	rm.logger.Info("registered data store for retention", zap.String("name", name))
}

// Start begins the retention enforcement loop
func (rm *RetentionManager) Start(ctx context.Context) error {
	rm.mu.Lock()
	if rm.running {
		rm.mu.Unlock()
		return fmt.Errorf("retention manager is already running")
	}
	rm.running = true
	rm.mu.Unlock()

	rm.logger.Info("starting retention manager",
		zap.Duration("check_interval", rm.config.CheckInterval),
	)

	rm.wg.Add(1)
	go rm.retentionLoop(ctx)

	return nil
}

// retentionLoop runs the periodic retention check
func (rm *RetentionManager) retentionLoop(ctx context.Context) {
	defer rm.wg.Done()

	// Run immediately on start
	rm.enforceAllPolicies(ctx)

	ticker := time.NewTicker(rm.config.CheckInterval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			rm.logger.Info("retention loop context cancelled")
			return
		case <-rm.stopChan:
			rm.logger.Info("retention loop stopped")
			return
		case <-ticker.C:
			rm.enforceAllPolicies(ctx)
		}
	}
}

// enforceAllPolicies enforces all retention policies
func (rm *RetentionManager) enforceAllPolicies(ctx context.Context) {
	rm.mu.RLock()
	policies := make([]*RetentionPolicy, 0, len(rm.policies))
	for _, p := range rm.policies {
		policies = append(policies, p)
	}
	rm.mu.RUnlock()

	for _, policy := range policies {
		if !policy.Enabled {
			continue
		}

		if err := rm.enforcePolicy(ctx, policy); err != nil {
			rm.logger.Error("failed to enforce retention policy",
				zap.String("policy", policy.Name),
				zap.Error(err),
			)
		}
	}
}

// enforcePolicy enforces a single retention policy
func (rm *RetentionManager) enforcePolicy(ctx context.Context, policy *RetentionPolicy) error {
	rm.logger.Info("enforcing retention policy", zap.String("policy", policy.Name))

	cutoffTime := time.Now().Add(-policy.DeleteAfter)

	rm.mu.RLock()
	store, exists := rm.dataStores[policy.DataType]
	rm.mu.RUnlock()

	if !exists {
		return fmt.Errorf("no data store registered for type: %s", policy.DataType)
	}

	if rm.config.DryRun {
		rm.logger.Info("dry run: would delete data",
			zap.String("policy", policy.Name),
			zap.Time("cutoff", cutoffTime),
		)
		return nil
	}

	deleted, err := store.DeleteOlderThan(ctx, cutoffTime)
	if err != nil {
		return fmt.Errorf("failed to delete old data: %w", err)
	}

	rm.mu.Lock()
	policy.LastRun = time.Now()
	policy.DeletedCount += deleted
	rm.mu.Unlock()

	rm.logger.Info("retention policy enforced",
		zap.String("policy", policy.Name),
		zap.Int64("deleted", deleted),
		zap.Time("cutoff", cutoffTime),
	)

	return nil
}

// EnforceNow immediately enforces a specific policy
func (rm *RetentionManager) EnforceNow(ctx context.Context, policyName string) error {
	rm.mu.RLock()
	policy, exists := rm.policies[policyName]
	rm.mu.RUnlock()

	if !exists {
		return fmt.Errorf("policy not found: %s", policyName)
	}

	return rm.enforcePolicy(ctx, policy)
}

// GetPolicyStatus returns the status of all policies
func (rm *RetentionManager) GetPolicyStatus() []RetentionPolicyStatus {
	rm.mu.RLock()
	defer rm.mu.RUnlock()

	statuses := make([]RetentionPolicyStatus, 0, len(rm.policies))
	for _, p := range rm.policies {
		statuses = append(statuses, RetentionPolicyStatus{
			Name:           p.Name,
			DataType:       p.DataType,
			RetentionDays:  p.RetentionDays,
			Enabled:        p.Enabled,
			LastRun:        p.LastRun,
			TotalDeleted:   p.DeletedCount,
		})
	}

	return statuses
}

// RetentionPolicyStatus represents the status of a retention policy
type RetentionPolicyStatus struct {
	Name           string    `json:"name"`
	DataType       string    `json:"data_type"`
	RetentionDays  int       `json:"retention_days"`
	Enabled        bool      `json:"enabled"`
	LastRun        time.Time `json:"last_run"`
	TotalDeleted   int64     `json:"total_deleted"`
}

// Stop stops the retention manager
func (rm *RetentionManager) Stop() {
	rm.mu.Lock()
	if !rm.running {
		rm.mu.Unlock()
		return
	}
	rm.running = false
	rm.mu.Unlock()

	close(rm.stopChan)
	rm.wg.Wait()
	rm.logger.Info("retention manager stopped")
}

// IsRunning returns whether the manager is running
func (rm *RetentionManager) IsRunning() bool {
	rm.mu.RLock()
	defer rm.mu.RUnlock()
	return rm.running
}

// SetDryRun enables or disables dry run mode
func (rm *RetentionManager) SetDryRun(enabled bool) {
	rm.mu.Lock()
	defer rm.mu.Unlock()
	rm.config.DryRun = enabled
}

// CreateDefaultPolicies creates default retention policies
func (rm *RetentionManager) CreateDefaultPolicies(eventRetention, auditRetention time.Duration) {
	rm.AddPolicy(&RetentionPolicy{
		Name:          "event_data",
		DataType:      "events",
		RetentionDays: int(eventRetention.Hours() / 24),
		DeleteAfter:   eventRetention,
		Enabled:       true,
	})

	rm.AddPolicy(&RetentionPolicy{
		Name:          "audit_logs",
		DataType:      "audit",
		RetentionDays: int(auditRetention.Hours() / 24),
		DeleteAfter:   auditRetention,
		Enabled:       true,
	})
}
