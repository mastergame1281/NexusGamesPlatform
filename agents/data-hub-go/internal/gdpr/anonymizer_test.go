package gdpr

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestNewProcessor(t *testing.T) {
	tests := []struct {
		name       string
		cfg        ProcessorConfig
		wantLength int
	}{
		{
			name: "default hash length",
			cfg: ProcessorConfig{
				Salt: "test-salt-12345678",
			},
			wantLength: 16,
		},
		{
			name: "custom hash length",
			cfg: ProcessorConfig{
				Salt:       "test-salt-12345678",
				HashLength: 32,
			},
			wantLength: 32,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			p := NewProcessor(tt.cfg)
			require.NotNil(t, p)
			assert.Equal(t, tt.cfg.Salt, p.salt)
			if tt.cfg.HashLength == 0 {
				assert.Equal(t, 16, p.hashLength)
			} else {
				assert.Equal(t, tt.cfg.HashLength, p.hashLength)
			}
		})
	}
}

func TestProcessor_Anonymize(t *testing.T) {
	processor := NewProcessor(ProcessorConfig{
		Salt:       "test-salt-12345678",
		HashLength: 16,
	})

	event := &Event{
		PlayerID:   "player-123",
		SessionID:  "session-456",
		IPAddress:  "192.168.1.1",
		IPCountry:  "US",
		EventType:  "bet",
		Amount:     100.50,
		Currency:   "USD",
		GameID:     "game-789",
		Timestamp:  time.Now(),
		Metadata: map[string]interface{}{
			"device": "mobile",
		},
	}

	anonymized := processor.Anonymize(event)

	// Verify PII is hashed
	assert.NotEmpty(t, anonymized.PlayerHash)
	assert.NotEqual(t, event.PlayerID, anonymized.PlayerHash)
	assert.Len(t, anonymized.PlayerHash, 16)

	assert.NotEmpty(t, anonymized.SessionHash)
	assert.NotEqual(t, event.SessionID, anonymized.SessionHash)
	assert.Len(t, anonymized.SessionHash, 16)

	// Verify non-PII is preserved
	assert.Equal(t, event.IPCountry, anonymized.IPCountry)
	assert.Equal(t, event.EventType, anonymized.EventType)
	assert.Equal(t, event.Amount, anonymized.Amount)
	assert.Equal(t, event.Currency, anonymized.Currency)
	assert.Equal(t, event.GameID, anonymized.GameID)
	assert.Equal(t, event.Timestamp, anonymized.Timestamp)

	// Verify ProcessedAt is set
	assert.False(t, anonymized.ProcessedAt.IsZero())
}

func TestProcessor_HashPII_Deterministic(t *testing.T) {
	processor := NewProcessor(ProcessorConfig{
		Salt:       "test-salt-12345678",
		HashLength: 16,
	})

	value := "player-123"

	// Hash the same value multiple times
	hash1 := processor.HashPII(value)
	hash2 := processor.HashPII(value)
	hash3 := processor.HashPII(value)

	// All hashes should be identical
	assert.Equal(t, hash1, hash2)
	assert.Equal(t, hash2, hash3)
}

func TestProcessor_HashPII_DifferentInputs(t *testing.T) {
	processor := NewProcessor(ProcessorConfig{
		Salt:       "test-salt-12345678",
		HashLength: 16,
	})

	hash1 := processor.HashPII("player-123")
	hash2 := processor.HashPII("player-456")

	// Different inputs should produce different hashes
	assert.NotEqual(t, hash1, hash2)
}

func TestProcessor_HashPII_DifferentSalts(t *testing.T) {
	processor1 := NewProcessor(ProcessorConfig{
		Salt:       "salt-one",
		HashLength: 16,
	})
	processor2 := NewProcessor(ProcessorConfig{
		Salt:       "salt-two",
		HashLength: 16,
	})

	value := "player-123"
	hash1 := processor1.HashPII(value)
	hash2 := processor2.HashPII(value)

	// Same input with different salts should produce different hashes
	assert.NotEqual(t, hash1, hash2)
}

func TestProcessor_HashPII_EmptyValue(t *testing.T) {
	processor := NewProcessor(ProcessorConfig{
		Salt:       "test-salt-12345678",
		HashLength: 16,
	})

	hash := processor.HashPII("")
	assert.Empty(t, hash)
}

func TestProcessor_IsSensitiveField(t *testing.T) {
	processor := NewProcessor(ProcessorConfig{
		Salt:            "test-salt-12345678",
		SensitiveFields: []string{"custom_pii", "another_field"},
	})

	// Default sensitive fields
	assert.True(t, processor.IsSensitiveField("email"))
	assert.True(t, processor.IsSensitiveField("phone"))
	assert.True(t, processor.IsSensitiveField("ip_address"))
	assert.True(t, processor.IsSensitiveField("password"))
	assert.True(t, processor.IsSensitiveField("credit_card"))

	// Custom sensitive fields
	assert.True(t, processor.IsSensitiveField("custom_pii"))
	assert.True(t, processor.IsSensitiveField("another_field"))

	// Non-sensitive fields
	assert.False(t, processor.IsSensitiveField("event_type"))
	assert.False(t, processor.IsSensitiveField("amount"))
	assert.False(t, processor.IsSensitiveField("game_id"))
}

func TestProcessor_SanitizeMetadata(t *testing.T) {
	processor := NewProcessor(ProcessorConfig{
		Salt: "test-salt-12345678",
	})

	metadata := map[string]interface{}{
		"device":     "mobile",
		"email":      "test@example.com", // sensitive
		"ip_address": "192.168.1.1",      // sensitive
		"version":    "1.0.0",
	}

	event := &Event{
		PlayerID:  "player-123",
		SessionID: "session-456",
		IPCountry: "US",
		EventType: "bet",
		Amount:    100.0,
		Currency:  "USD",
		GameID:    "game-789",
		Timestamp: time.Now(),
		Metadata:  metadata,
	}

	anonymized := processor.Anonymize(event)

	// Sensitive fields should be removed
	_, hasEmail := anonymized.Metadata["email"]
	assert.False(t, hasEmail)

	_, hasIP := anonymized.Metadata["ip_address"]
	assert.False(t, hasIP)

	// Non-sensitive fields should be preserved
	assert.Equal(t, "mobile", anonymized.Metadata["device"])
	assert.Equal(t, "1.0.0", anonymized.Metadata["version"])
}

func TestProcessor_AnonymizeMap(t *testing.T) {
	processor := NewProcessor(ProcessorConfig{
		Salt:       "test-salt-12345678",
		HashLength: 16,
	})

	data := map[string]interface{}{
		"user_id":    "12345",
		"email":      "test@example.com",
		"event_type": "login",
		"amount":     100.0,
	}

	result := processor.AnonymizeMap(data)

	// Non-sensitive fields preserved
	assert.Equal(t, "12345", result["user_id"])
	assert.Equal(t, "login", result["event_type"])
	assert.Equal(t, 100.0, result["amount"])

	// Sensitive fields hashed (with _hash suffix)
	_, hasEmail := result["email"]
	assert.False(t, hasEmail)

	emailHash, hasEmailHash := result["email_hash"]
	assert.True(t, hasEmailHash)
	assert.NotEmpty(t, emailHash)
}

func TestProcessor_ValidateSalt(t *testing.T) {
	tests := []struct {
		name    string
		salt    string
		wantErr error
	}{
		{
			name:    "empty salt",
			salt:    "",
			wantErr: ErrSaltRequired,
		},
		{
			name:    "short salt",
			salt:    "short",
			wantErr: ErrSaltTooShort,
		},
		{
			name:    "valid salt",
			salt:    "this-is-a-valid-salt-12345678",
			wantErr: nil,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			processor := NewProcessor(ProcessorConfig{
				Salt: tt.salt,
			})

			err := processor.ValidateSalt()
			if tt.wantErr != nil {
				assert.Equal(t, tt.wantErr, err)
			} else {
				assert.NoError(t, err)
			}
		})
	}
}

func TestProcessor_AnonymizeEvent_Interface(t *testing.T) {
	processor := NewProcessor(ProcessorConfig{
		Salt:       "test-salt-12345678",
		HashLength: 16,
	})

	// Test with pointer to Event
	event := &Event{
		PlayerID:  "player-123",
		SessionID: "session-456",
		IPCountry: "US",
		EventType: "bet",
		Amount:    100.0,
		Currency:  "USD",
		GameID:    "game-789",
		Timestamp: time.Now(),
	}

	anonymized := processor.AnonymizeEvent(event)
	assert.NotEmpty(t, anonymized.PlayerHash)
	assert.NotEmpty(t, anonymized.SessionHash)

	// Test with Event value
	eventValue := Event{
		PlayerID:  "player-456",
		SessionID: "session-789",
		IPCountry: "UK",
		EventType: "win",
		Amount:    200.0,
		Currency:  "GBP",
		GameID:    "game-abc",
		Timestamp: time.Now(),
	}

	anonymizedValue := processor.AnonymizeEvent(eventValue)
	assert.NotEmpty(t, anonymizedValue.PlayerHash)
	assert.NotEmpty(t, anonymizedValue.SessionHash)
}

func BenchmarkProcessor_HashPII(b *testing.B) {
	processor := NewProcessor(ProcessorConfig{
		Salt:       "benchmark-salt-12345678",
		HashLength: 16,
	})

	value := "player-123456789"

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		processor.HashPII(value)
	}
}

func BenchmarkProcessor_Anonymize(b *testing.B) {
	processor := NewProcessor(ProcessorConfig{
		Salt:       "benchmark-salt-12345678",
		HashLength: 16,
	})

	event := &Event{
		PlayerID:   "player-123",
		SessionID:  "session-456",
		IPAddress:  "192.168.1.1",
		IPCountry:  "US",
		EventType:  "bet",
		Amount:     100.50,
		Currency:   "USD",
		GameID:     "game-789",
		Timestamp:  time.Now(),
		Metadata: map[string]interface{}{
			"device":   "mobile",
			"platform": "ios",
		},
	}

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		processor.Anonymize(event)
	}
}
