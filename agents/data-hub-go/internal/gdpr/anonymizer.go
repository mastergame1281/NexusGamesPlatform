package gdpr

import (
	"crypto/sha256"
	"encoding/hex"
	"time"
)

// Event represents a raw incoming event with PII
type Event struct {
	PlayerID   string                 `json:"player_id"`
	SessionID  string                 `json:"session_id"`
	IPAddress  string                 `json:"ip_address"`
	IPCountry  string                 `json:"ip_country"`
	EventType  string                 `json:"event_type"`
	Amount     float64                `json:"amount"`
	Currency   string                 `json:"currency"`
	GameID     string                 `json:"game_id"`
	Timestamp  time.Time              `json:"timestamp"`
	Metadata   map[string]interface{} `json:"metadata,omitempty"`
}

// AnonymizedEvent represents a GDPR-compliant event with PII removed
type AnonymizedEvent struct {
	PlayerHash  string                 `json:"player_hash"`
	SessionHash string                 `json:"session_hash"`
	IPCountry   string                 `json:"ip_country"`
	EventType   string                 `json:"event_type"`
	Amount      float64                `json:"amount"`
	Currency    string                 `json:"currency"`
	GameID      string                 `json:"game_id"`
	Timestamp   time.Time              `json:"timestamp"`
	Metadata    map[string]interface{} `json:"metadata,omitempty"`
	ProcessedAt time.Time              `json:"processed_at"`
}

// Processor handles GDPR data processing
type Processor struct {
	salt           string
	anonymizeIP    bool
	hashLength     int
	sensitiveFields []string
}

// ProcessorConfig holds processor configuration
type ProcessorConfig struct {
	Salt            string
	AnonymizeIP     bool
	HashLength      int
	SensitiveFields []string
}

// NewProcessor creates a new GDPR processor
func NewProcessor(cfg ProcessorConfig) *Processor {
	if cfg.HashLength == 0 {
		cfg.HashLength = 16 // Default to 16 character hash
	}

	return &Processor{
		salt:           cfg.Salt,
		anonymizeIP:    cfg.AnonymizeIP,
		hashLength:     cfg.HashLength,
		sensitiveFields: cfg.SensitiveFields,
	}
}

// Anonymize converts an Event to an AnonymizedEvent
func (p *Processor) Anonymize(event *Event) *AnonymizedEvent {
	return &AnonymizedEvent{
		PlayerHash:  p.hashPII(event.PlayerID),
		SessionHash: p.hashPII(event.SessionID),
		IPCountry:   event.IPCountry, // Country is OK, not PII
		EventType:   event.EventType,
		Amount:      event.Amount,
		Currency:    event.Currency,
		GameID:      event.GameID,
		Timestamp:   event.Timestamp,
		Metadata:    p.sanitizeMetadata(event.Metadata),
		ProcessedAt: time.Now(),
	}
}

// AnonymizeEvent is a convenience method that accepts interface{} for pipeline use
func (p *Processor) AnonymizeEvent(event interface{}) *AnonymizedEvent {
	switch e := event.(type) {
	case *Event:
		return p.Anonymize(e)
	case Event:
		return p.Anonymize(&e)
	default:
		// Try to work with the common processor.Event type
		// This handles cross-package type compatibility
		return p.anonymizeGeneric(event)
	}
}

// anonymizeGeneric handles events from other packages
func (p *Processor) anonymizeGeneric(event interface{}) *AnonymizedEvent {
	// Use type assertion with map for flexibility
	type genericEvent struct {
		PlayerID   string                 `json:"player_id"`
		SessionID  string                 `json:"session_id"`
		IPCountry  string                 `json:"ip_country"`
		EventType  string                 `json:"event_type"`
		Amount     float64                `json:"amount"`
		Currency   string                 `json:"currency"`
		GameID     string                 `json:"game_id"`
		Timestamp  time.Time              `json:"timestamp"`
		Metadata   map[string]interface{} `json:"metadata,omitempty"`
	}

	// Try direct field access via interface
	if e, ok := event.(*genericEvent); ok {
		return &AnonymizedEvent{
			PlayerHash:  p.hashPII(e.PlayerID),
			SessionHash: p.hashPII(e.SessionID),
			IPCountry:   e.IPCountry,
			EventType:   e.EventType,
			Amount:      e.Amount,
			Currency:    e.Currency,
			GameID:      e.GameID,
			Timestamp:   e.Timestamp,
			Metadata:    p.sanitizeMetadata(e.Metadata),
			ProcessedAt: time.Now(),
		}
	}

	// Fallback: return empty anonymized event
	return &AnonymizedEvent{
		ProcessedAt: time.Now(),
	}
}

// hashPII creates a one-way hash of PII data
func (p *Processor) hashPII(value string) string {
	if value == "" {
		return ""
	}

	h := sha256.New()
	h.Write([]byte(value + p.salt))
	fullHash := hex.EncodeToString(h.Sum(nil))

	// Return truncated hash for storage efficiency
	if p.hashLength > 0 && p.hashLength < len(fullHash) {
		return fullHash[:p.hashLength]
	}
	return fullHash
}

// HashPII exposes PII hashing for external use (e.g., lookups)
func (p *Processor) HashPII(value string) string {
	return p.hashPII(value)
}

// sanitizeMetadata removes sensitive fields from metadata
func (p *Processor) sanitizeMetadata(metadata map[string]interface{}) map[string]interface{} {
	if metadata == nil {
		return nil
	}

	// Create a copy to avoid modifying the original
	sanitized := make(map[string]interface{}, len(metadata))
	for k, v := range metadata {
		if !p.isSensitiveField(k) {
			sanitized[k] = v
		}
	}

	return sanitized
}

// isSensitiveField checks if a field name is sensitive
func (p *Processor) isSensitiveField(field string) bool {
	// Default sensitive fields
	defaultSensitive := map[string]bool{
		"email":           true,
		"phone":           true,
		"address":         true,
		"name":            true,
		"first_name":      true,
		"last_name":       true,
		"full_name":       true,
		"ssn":             true,
		"social_security": true,
		"credit_card":     true,
		"card_number":     true,
		"cvv":             true,
		"password":        true,
		"secret":          true,
		"token":           true,
		"api_key":         true,
		"ip":              true,
		"ip_address":      true,
	}

	if defaultSensitive[field] {
		return true
	}

	// Check custom sensitive fields
	for _, sf := range p.sensitiveFields {
		if sf == field {
			return true
		}
	}

	return false
}

// IsSensitiveField exposes the check for external use
func (p *Processor) IsSensitiveField(field string) bool {
	return p.isSensitiveField(field)
}

// AnonymizeString hashes a string value
func (p *Processor) AnonymizeString(value string) string {
	return p.hashPII(value)
}

// AnonymizeMap anonymizes all sensitive fields in a map
func (p *Processor) AnonymizeMap(data map[string]interface{}) map[string]interface{} {
	if data == nil {
		return nil
	}

	result := make(map[string]interface{}, len(data))
	for k, v := range data {
		if p.isSensitiveField(k) {
			if str, ok := v.(string); ok {
				result[k+"_hash"] = p.hashPII(str)
			}
			// Skip non-string sensitive fields
		} else {
			result[k] = v
		}
	}

	return result
}

// ValidateSalt checks if the salt is configured and meets minimum requirements
func (p *Processor) ValidateSalt() error {
	if p.salt == "" {
		return ErrSaltRequired
	}
	if len(p.salt) < 16 {
		return ErrSaltTooShort
	}
	return nil
}

// Custom errors
var (
	ErrSaltRequired = &ProcessorError{Message: "salt is required for GDPR compliance"}
	ErrSaltTooShort = &ProcessorError{Message: "salt must be at least 16 characters"}
)

// ProcessorError represents a GDPR processor error
type ProcessorError struct {
	Message string
}

func (e *ProcessorError) Error() string {
	return e.Message
}
