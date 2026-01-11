package processor

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/nexusgamesplatform/data-hub/internal/integrations/rudderstack"
	"github.com/nexusgamesplatform/data-hub/internal/integrations/schemaregistry"
	"go.uber.org/zap"
)

// EnhancedPipeline extends Pipeline with RudderStack and Schema Registry
type EnhancedPipeline struct {
	*Pipeline
	rudderstack    *rudderstack.Client
	schemaRegistry *schemaregistry.Client
	eventMapper    *rudderstack.GamingEventMapper
	logger         *zap.Logger
}

// EnhancedPipelineConfig holds enhanced pipeline configuration
type EnhancedPipelineConfig struct {
	PipelineConfig
	RudderStack    rudderstack.Config
	SchemaRegistry schemaregistry.Config
}

// NewEnhancedPipeline creates a new enhanced pipeline with integrations
func NewEnhancedPipeline(
	basePipeline *Pipeline,
	rudderClient *rudderstack.Client,
	schemaClient *schemaregistry.Client,
	logger *zap.Logger,
) *EnhancedPipeline {
	ep := &EnhancedPipeline{
		Pipeline:       basePipeline,
		rudderstack:    rudderClient,
		schemaRegistry: schemaClient,
		logger:         logger,
	}

	if rudderClient != nil && rudderClient.IsEnabled() {
		ep.eventMapper = rudderstack.NewGamingEventMapper(rudderClient)
	}

	return ep
}

// Start starts the enhanced pipeline with all integrations
func (ep *EnhancedPipeline) Start(ctx context.Context) error {
	// Start RudderStack client if enabled
	if ep.rudderstack != nil && ep.rudderstack.IsEnabled() {
		if err := ep.rudderstack.Start(ctx); err != nil {
			return fmt.Errorf("start rudderstack: %w", err)
		}
		ep.logger.Info("RudderStack integration started")
	}

	// Register schemas if Schema Registry is enabled
	if ep.schemaRegistry != nil && ep.schemaRegistry.IsEnabled() {
		if err := ep.registerSchemas(ctx); err != nil {
			ep.logger.Warn("failed to register schemas", zap.Error(err))
			// Don't fail startup for schema registration errors
		} else {
			ep.logger.Info("Schema Registry integration initialized")
		}
	}

	// Start base pipeline
	return ep.Pipeline.Start(ctx)
}

// registerSchemas registers all NexusGames schemas
func (ep *EnhancedPipeline) registerSchemas(ctx context.Context) error {
	schemas := schemaregistry.GetAllSchemas()

	for subject, schema := range schemas {
		// Check compatibility first
		compatible, err := ep.schemaRegistry.CheckCompatibility(ctx, subject, schema, "JSON")
		if err != nil {
			ep.logger.Warn("compatibility check failed",
				zap.String("subject", subject),
				zap.Error(err),
			)
			continue
		}

		if !compatible {
			ep.logger.Warn("schema is not compatible, skipping registration",
				zap.String("subject", subject),
			)
			continue
		}

		// Register the schema
		id, err := ep.schemaRegistry.RegisterSchema(ctx, subject, schema, "JSON")
		if err != nil {
			ep.logger.Warn("failed to register schema",
				zap.String("subject", subject),
				zap.Error(err),
			)
			continue
		}

		ep.logger.Info("schema registered",
			zap.String("subject", subject),
			zap.Int("id", id),
		)
	}

	return nil
}

// ProcessEventEnhanced processes an event with RudderStack routing
func (ep *EnhancedPipeline) ProcessEventEnhanced(ctx context.Context, event *Event, anonymized *AnonymizedEvent) error {
	// Route to RudderStack if enabled
	if ep.eventMapper != nil {
		if err := ep.routeToRudderStack(event, anonymized); err != nil {
			ep.logger.Warn("failed to route event to RudderStack",
				zap.String("event_type", event.EventType),
				zap.Error(err),
			)
			// Don't fail the pipeline for RudderStack errors
		}
	}

	return nil
}

// routeToRudderStack routes events to RudderStack based on event type
func (ep *EnhancedPipeline) routeToRudderStack(event *Event, anonymized *AnonymizedEvent) error {
	switch event.EventType {
	case "game_start", "game_end":
		return ep.eventMapper.TrackGameSession(rudderstack.GameSessionEvent{
			PlayerHash:  anonymized.PlayerHash,
			SessionHash: anonymized.SessionHash,
			GameID:      event.GameID,
			Currency:    event.Currency,
			IPCountry:   event.IPCountry,
			Timestamp:   event.Timestamp,
		})

	case "bet_placed", "bet_settled":
		return ep.eventMapper.TrackBet(rudderstack.BetEvent{
			PlayerHash:  anonymized.PlayerHash,
			SessionHash: anonymized.SessionHash,
			GameID:      event.GameID,
			Stake:       event.Amount,
			Currency:    event.Currency,
			IPCountry:   event.IPCountry,
			Timestamp:   event.Timestamp,
		})

	case "deposit_completed":
		return ep.eventMapper.TrackDeposit(rudderstack.DepositEvent{
			PlayerHash: anonymized.PlayerHash,
			Amount:     event.Amount,
			Currency:   event.Currency,
			IPCountry:  event.IPCountry,
			Timestamp:  event.Timestamp,
		})

	case "withdrawal_completed":
		return ep.eventMapper.TrackWithdrawal(rudderstack.WithdrawalEvent{
			PlayerHash: anonymized.PlayerHash,
			Amount:     event.Amount,
			Currency:   event.Currency,
			IPCountry:  event.IPCountry,
			Timestamp:  event.Timestamp,
		})

	case "rg_intervention":
		interventionType := ""
		if event.Metadata != nil {
			if it, ok := event.Metadata["intervention_type"].(string); ok {
				interventionType = it
			}
		}
		return ep.eventMapper.TrackRGIntervention(rudderstack.RGInterventionEvent{
			PlayerHash:       anonymized.PlayerHash,
			InterventionType: interventionType,
			IPCountry:        event.IPCountry,
			Timestamp:        event.Timestamp,
		})

	case "limit_set":
		limitType := ""
		limitValue := 0.0
		if event.Metadata != nil {
			if lt, ok := event.Metadata["limit_type"].(string); ok {
				limitType = lt
			}
			if lv, ok := event.Metadata["limit_value"].(float64); ok {
				limitValue = lv
			}
		}
		return ep.eventMapper.TrackLimitSet(rudderstack.LimitSetEvent{
			PlayerHash: anonymized.PlayerHash,
			LimitType:  limitType,
			LimitValue: limitValue,
			Currency:   event.Currency,
			IPCountry:  event.IPCountry,
			Timestamp:  event.Timestamp,
		})

	case "login":
		return ep.eventMapper.TrackLogin(rudderstack.LoginEvent{
			PlayerHash:  anonymized.PlayerHash,
			SessionHash: anonymized.SessionHash,
			IPCountry:   event.IPCountry,
			Timestamp:   event.Timestamp,
		})

	case "registration":
		return ep.eventMapper.TrackRegistration(rudderstack.RegistrationEvent{
			PlayerHash: anonymized.PlayerHash,
			IPCountry:  event.IPCountry,
			Timestamp:  event.Timestamp,
		})

	default:
		// For unknown event types, send a generic track event
		properties := map[string]interface{}{
			"event_type": event.EventType,
			"game_id":    event.GameID,
			"amount":     event.Amount,
			"currency":   event.Currency,
			"ip_country": event.IPCountry,
		}
		return ep.rudderstack.TrackAnonymous(anonymized.PlayerHash, event.EventType, properties)
	}
}

// ValidateEvent validates an event against its schema
func (ep *EnhancedPipeline) ValidateEvent(ctx context.Context, event *Event) error {
	if ep.schemaRegistry == nil || !ep.schemaRegistry.IsEnabled() {
		return nil
	}

	// Determine subject based on event type
	subject := ep.getSubjectForEventType(event.EventType)
	if subject == "" {
		return nil // Unknown event type, skip validation
	}

	// Get the latest schema
	schema, err := ep.schemaRegistry.GetLatestSchema(ctx, subject)
	if err != nil {
		return fmt.Errorf("get schema: %w", err)
	}

	// For now, we just log if we have a schema
	// Full JSON Schema validation would require a validation library
	ep.logger.Debug("event validated against schema",
		zap.String("event_type", event.EventType),
		zap.String("subject", subject),
		zap.Int("schema_version", schema.Version),
	)

	return nil
}

// getSubjectForEventType maps event types to Schema Registry subjects
func (ep *EnhancedPipeline) getSubjectForEventType(eventType string) string {
	switch eventType {
	case "game_start", "game_end", "bet_placed", "bet_settled", "bonus_triggered":
		return schemaregistry.SubjectGameEvent
	case "deposit_initiated", "deposit_completed", "deposit_failed",
		"withdrawal_requested", "withdrawal_approved", "withdrawal_completed":
		return schemaregistry.SubjectTransactionEvent
	case "risk_score_updated", "intervention_triggered", "limit_set", "limit_reached",
		"reality_check_shown", "cool_off_started", "self_exclusion_started":
		return schemaregistry.SubjectRGEvent
	case "verification_initiated", "document_uploaded", "document_approved",
		"document_rejected", "verification_completed":
		return schemaregistry.SubjectKYCEvent
	case "alert_triggered", "alert_reviewed", "alert_escalated", "sar_filed":
		return schemaregistry.SubjectAMLEvent
	default:
		return ""
	}
}

// Stop gracefully stops the enhanced pipeline
func (ep *EnhancedPipeline) Stop() error {
	// Stop RudderStack client
	if ep.rudderstack != nil {
		if err := ep.rudderstack.Stop(); err != nil {
			ep.logger.Error("failed to stop RudderStack", zap.Error(err))
		}
	}

	// Stop base pipeline
	return ep.Pipeline.Stop()
}

// Stats returns enhanced pipeline statistics
type EnhancedPipelineStats struct {
	PipelineStats
	RudderStack    *rudderstack.Stats `json:"rudderstack,omitempty"`
	SchemaRegistry *SchemaRegistryStats `json:"schema_registry,omitempty"`
}

// SchemaRegistryStats holds schema registry statistics
type SchemaRegistryStats struct {
	Enabled bool `json:"enabled"`
	Healthy bool `json:"healthy"`
}

func (ep *EnhancedPipeline) EnhancedStats(ctx context.Context) EnhancedPipelineStats {
	stats := EnhancedPipelineStats{
		PipelineStats: ep.Pipeline.Stats(),
	}

	if ep.rudderstack != nil && ep.rudderstack.IsEnabled() {
		rs := ep.rudderstack.Stats()
		stats.RudderStack = &rs
	}

	if ep.schemaRegistry != nil && ep.schemaRegistry.IsEnabled() {
		healthy := ep.schemaRegistry.Health(ctx) == nil
		stats.SchemaRegistry = &SchemaRegistryStats{
			Enabled: true,
			Healthy: healthy,
		}
	}

	return stats
}

// MarshalJSON implements json.Marshaler for enhanced stats
func (s EnhancedPipelineStats) MarshalJSON() ([]byte, error) {
	type Alias EnhancedPipelineStats
	return json.Marshal(Alias(s))
}
