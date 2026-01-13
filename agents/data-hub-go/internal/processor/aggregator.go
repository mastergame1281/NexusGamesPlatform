package processor

import (
	"sync"
	"time"

	"github.com/nexusgamesplatform/data-hub/internal/gdpr"
)

// AggregationType defines the type of aggregation
type AggregationType int

const (
	CountAggregation AggregationType = iota
	SumAggregation
	AvgAggregation
	MinAggregation
	MaxAggregation
	DistinctCountAggregation
)

// AggregationKey represents a unique key for aggregation
type AggregationKey struct {
	Dimension string
	Value     string
	TimeKey   string
}

// AggregationResult holds the result of an aggregation
type AggregationResult struct {
	Key           AggregationKey  `json:"key"`
	Count         int64           `json:"count"`
	Sum           float64         `json:"sum"`
	Avg           float64         `json:"avg"`
	Min           float64         `json:"min"`
	Max           float64         `json:"max"`
	DistinctCount int             `json:"distinct_count"`
	LastUpdated   time.Time       `json:"last_updated"`
	Values        map[string]bool `json:"-"` // For distinct count
}

// AggregatorConfig holds aggregator configuration
type AggregatorConfig struct {
	Dimensions     []string      // Fields to group by
	ValueField     string        // Field to aggregate
	TimeGranularity time.Duration // Time bucketing
	TTL            time.Duration // Aggregation expiry
}

// Aggregator performs real-time aggregations on events
type Aggregator struct {
	config       AggregatorConfig
	aggregations map[string]*AggregationResult
	mu           sync.RWMutex
	stopCleanup  chan struct{}
}

// NewAggregator creates a new aggregator
func NewAggregator(config AggregatorConfig) *Aggregator {
	a := &Aggregator{
		config:       config,
		aggregations: make(map[string]*AggregationResult),
		stopCleanup:  make(chan struct{}),
	}

	// Start background cleanup
	go a.cleanupLoop()

	return a
}

// Update updates aggregations with a new event
func (a *Aggregator) Update(event *gdpr.AnonymizedEvent) {
	a.mu.Lock()
	defer a.mu.Unlock()

	// Generate aggregation keys based on dimensions
	keys := a.generateKeys(event)

	for _, key := range keys {
		keyStr := a.keyToString(key)
		result, exists := a.aggregations[keyStr]
		if !exists {
			result = &AggregationResult{
				Key:    key,
				Min:    event.Amount,
				Max:    event.Amount,
				Values: make(map[string]bool),
			}
			a.aggregations[keyStr] = result
		}

		// Update aggregations
		result.Count++
		result.Sum += event.Amount
		result.Avg = result.Sum / float64(result.Count)

		if event.Amount < result.Min {
			result.Min = event.Amount
		}
		if event.Amount > result.Max {
			result.Max = event.Amount
		}

		// Track distinct player hashes
		result.Values[event.PlayerHash] = true
		result.DistinctCount = len(result.Values)
		result.LastUpdated = time.Now()
	}
}

// generateKeys generates aggregation keys for all configured dimensions
func (a *Aggregator) generateKeys(event *gdpr.AnonymizedEvent) []AggregationKey {
	timeKey := event.Timestamp.Truncate(a.config.TimeGranularity).Format(time.RFC3339)
	keys := make([]AggregationKey, 0, len(a.config.Dimensions)+1)

	// Always add global aggregation
	keys = append(keys, AggregationKey{
		Dimension: "global",
		Value:     "all",
		TimeKey:   timeKey,
	})

	// Add dimension-specific aggregations
	for _, dim := range a.config.Dimensions {
		var value string
		switch dim {
		case "event_type":
			value = event.EventType
		case "game_id":
			value = event.GameID
		case "currency":
			value = event.Currency
		case "ip_country":
			value = event.IPCountry
		default:
			continue
		}

		keys = append(keys, AggregationKey{
			Dimension: dim,
			Value:     value,
			TimeKey:   timeKey,
		})
	}

	return keys
}

// keyToString converts an AggregationKey to a string for map lookup
func (a *Aggregator) keyToString(key AggregationKey) string {
	return key.Dimension + ":" + key.Value + ":" + key.TimeKey
}

// Get returns the aggregation result for a specific key
func (a *Aggregator) Get(dimension, value, timeKey string) (*AggregationResult, bool) {
	a.mu.RLock()
	defer a.mu.RUnlock()

	key := AggregationKey{
		Dimension: dimension,
		Value:     value,
		TimeKey:   timeKey,
	}
	result, exists := a.aggregations[a.keyToString(key)]
	return result, exists
}

// GetByDimension returns all aggregations for a specific dimension
func (a *Aggregator) GetByDimension(dimension string) []*AggregationResult {
	a.mu.RLock()
	defer a.mu.RUnlock()

	var results []*AggregationResult
	for _, result := range a.aggregations {
		if result.Key.Dimension == dimension {
			results = append(results, result)
		}
	}
	return results
}

// GetAll returns all aggregation results
func (a *Aggregator) GetAll() map[string]*AggregationResult {
	a.mu.RLock()
	defer a.mu.RUnlock()

	// Return a copy to avoid race conditions
	copy := make(map[string]*AggregationResult, len(a.aggregations))
	for k, v := range a.aggregations {
		copy[k] = v
	}
	return copy
}

// GetTopN returns top N results by count for a dimension
func (a *Aggregator) GetTopN(dimension string, n int) []*AggregationResult {
	results := a.GetByDimension(dimension)

	// Sort by count descending (simple bubble sort for small N)
	for i := 0; i < len(results)-1; i++ {
		for j := 0; j < len(results)-i-1; j++ {
			if results[j].Count < results[j+1].Count {
				results[j], results[j+1] = results[j+1], results[j]
			}
		}
	}

	if n > len(results) {
		n = len(results)
	}
	return results[:n]
}

// Reset clears all aggregations
func (a *Aggregator) Reset() {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.aggregations = make(map[string]*AggregationResult)
}

// cleanupLoop periodically removes expired aggregations
func (a *Aggregator) cleanupLoop() {
	if a.config.TTL == 0 {
		return
	}

	ticker := time.NewTicker(a.config.TTL / 2)
	defer ticker.Stop()

	for {
		select {
		case <-ticker.C:
			a.cleanup()
		case <-a.stopCleanup:
			return
		}
	}
}

// cleanup removes expired aggregations
func (a *Aggregator) cleanup() {
	a.mu.Lock()
	defer a.mu.Unlock()

	now := time.Now()
	for key, result := range a.aggregations {
		if now.Sub(result.LastUpdated) > a.config.TTL {
			delete(a.aggregations, key)
		}
	}
}

// Stop stops the aggregator cleanup loop
func (a *Aggregator) Stop() {
	close(a.stopCleanup)
}

// Stats returns aggregator statistics
func (a *Aggregator) Stats() AggregatorStats {
	a.mu.RLock()
	defer a.mu.RUnlock()

	var totalCount int64
	var totalSum float64
	dimensions := make(map[string]int)

	for _, result := range a.aggregations {
		totalCount += result.Count
		totalSum += result.Sum
		dimensions[result.Key.Dimension]++
	}

	return AggregatorStats{
		TotalAggregations: len(a.aggregations),
		TotalCount:        totalCount,
		TotalSum:          totalSum,
		DimensionCounts:   dimensions,
	}
}

// AggregatorStats holds aggregator statistics
type AggregatorStats struct {
	TotalAggregations int            `json:"total_aggregations"`
	TotalCount        int64          `json:"total_count"`
	TotalSum          float64        `json:"total_sum"`
	DimensionCounts   map[string]int `json:"dimension_counts"`
}

// MultiAggregator manages multiple aggregators with different configurations
type MultiAggregator struct {
	aggregators map[string]*Aggregator
	mu          sync.RWMutex
}

// NewMultiAggregator creates a multi-aggregator
func NewMultiAggregator() *MultiAggregator {
	return &MultiAggregator{
		aggregators: make(map[string]*Aggregator),
	}
}

// AddAggregator adds an aggregator with a name
func (ma *MultiAggregator) AddAggregator(name string, config AggregatorConfig) {
	ma.mu.Lock()
	defer ma.mu.Unlock()
	ma.aggregators[name] = NewAggregator(config)
}

// Update updates all aggregators with an event
func (ma *MultiAggregator) Update(event *gdpr.AnonymizedEvent) {
	ma.mu.RLock()
	defer ma.mu.RUnlock()

	for _, agg := range ma.aggregators {
		agg.Update(event)
	}
}

// Get returns a specific aggregator
func (ma *MultiAggregator) Get(name string) (*Aggregator, bool) {
	ma.mu.RLock()
	defer ma.mu.RUnlock()
	agg, exists := ma.aggregators[name]
	return agg, exists
}

// Stop stops all aggregators
func (ma *MultiAggregator) Stop() {
	ma.mu.Lock()
	defer ma.mu.Unlock()

	for _, agg := range ma.aggregators {
		agg.Stop()
	}
}
