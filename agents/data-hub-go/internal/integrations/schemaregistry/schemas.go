package schemaregistry

// NexusGames Event Schemas (JSON Schema format)
// These schemas define the structure of events flowing through the data hub

// GameEventSchema defines the schema for game-related events
const GameEventSchema = `{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "title": "NexusGames Game Event",
  "description": "Schema for game session and betting events",
  "required": ["player_id", "session_id", "event_type", "timestamp"],
  "properties": {
    "player_id": {
      "type": "string",
      "description": "Unique player identifier (will be hashed for GDPR)"
    },
    "session_id": {
      "type": "string",
      "description": "Unique session identifier (will be hashed for GDPR)"
    },
    "ip_address": {
      "type": "string",
      "format": "ipv4",
      "description": "Player IP address (will be anonymized)"
    },
    "ip_country": {
      "type": "string",
      "pattern": "^[A-Z]{2}$",
      "description": "ISO 3166-1 alpha-2 country code"
    },
    "event_type": {
      "type": "string",
      "enum": ["game_start", "game_end", "bet_placed", "bet_settled", "bonus_triggered", "jackpot_contribution", "jackpot_win"],
      "description": "Type of game event"
    },
    "game_id": {
      "type": "string",
      "description": "Unique game identifier"
    },
    "game_type": {
      "type": "string",
      "enum": ["slots", "table_games", "live_casino", "poker", "sports", "lottery", "bingo"],
      "description": "Category of the game"
    },
    "provider": {
      "type": "string",
      "description": "Game provider name"
    },
    "amount": {
      "type": "number",
      "minimum": 0,
      "description": "Transaction amount"
    },
    "currency": {
      "type": "string",
      "pattern": "^[A-Z]{3}$",
      "description": "ISO 4217 currency code"
    },
    "timestamp": {
      "type": "string",
      "format": "date-time",
      "description": "Event timestamp in ISO 8601 format"
    },
    "metadata": {
      "type": "object",
      "description": "Additional event-specific data"
    }
  }
}`

// TransactionEventSchema defines the schema for financial transactions
const TransactionEventSchema = `{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "title": "NexusGames Transaction Event",
  "description": "Schema for deposit, withdrawal, and transfer events",
  "required": ["player_id", "transaction_id", "event_type", "amount", "currency", "timestamp"],
  "properties": {
    "player_id": {
      "type": "string",
      "description": "Unique player identifier"
    },
    "transaction_id": {
      "type": "string",
      "description": "Unique transaction identifier"
    },
    "event_type": {
      "type": "string",
      "enum": ["deposit_initiated", "deposit_completed", "deposit_failed", "withdrawal_requested", "withdrawal_approved", "withdrawal_completed", "withdrawal_cancelled", "transfer", "refund"],
      "description": "Type of transaction event"
    },
    "amount": {
      "type": "number",
      "minimum": 0,
      "description": "Transaction amount"
    },
    "currency": {
      "type": "string",
      "pattern": "^[A-Z]{3}$",
      "description": "ISO 4217 currency code"
    },
    "payment_method": {
      "type": "string",
      "enum": ["card", "bank_transfer", "e_wallet", "crypto", "prepaid", "pix", "upi"],
      "description": "Payment method used"
    },
    "payment_provider": {
      "type": "string",
      "description": "Payment provider name"
    },
    "ip_address": {
      "type": "string",
      "format": "ipv4",
      "description": "Player IP address"
    },
    "ip_country": {
      "type": "string",
      "pattern": "^[A-Z]{2}$",
      "description": "ISO 3166-1 alpha-2 country code"
    },
    "timestamp": {
      "type": "string",
      "format": "date-time",
      "description": "Event timestamp"
    },
    "metadata": {
      "type": "object",
      "description": "Additional transaction data"
    }
  }
}`

// RGEventSchema defines the schema for responsible gaming events
const RGEventSchema = `{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "title": "NexusGames Responsible Gaming Event",
  "description": "Schema for RG monitoring and intervention events",
  "required": ["player_id", "event_type", "timestamp"],
  "properties": {
    "player_id": {
      "type": "string",
      "description": "Unique player identifier"
    },
    "event_type": {
      "type": "string",
      "enum": ["risk_score_updated", "intervention_triggered", "limit_set", "limit_reached", "reality_check_shown", "reality_check_acknowledged", "cool_off_started", "cool_off_ended", "self_exclusion_started", "self_exclusion_ended", "session_timeout"],
      "description": "Type of RG event"
    },
    "risk_score": {
      "type": "number",
      "minimum": 0,
      "maximum": 100,
      "description": "Current RG risk score"
    },
    "risk_level": {
      "type": "string",
      "enum": ["low", "moderate", "high", "critical"],
      "description": "Risk level classification"
    },
    "intervention_type": {
      "type": "string",
      "enum": ["reality_check", "popup_warning", "mandatory_break", "deposit_limit_reduction", "account_review", "manual_outreach"],
      "description": "Type of intervention if applicable"
    },
    "limit_type": {
      "type": "string",
      "enum": ["deposit_daily", "deposit_weekly", "deposit_monthly", "loss_daily", "loss_weekly", "loss_monthly", "wager_daily", "session_duration", "cool_off"],
      "description": "Type of limit if applicable"
    },
    "limit_value": {
      "type": "number",
      "description": "Limit value (amount or duration in minutes)"
    },
    "currency": {
      "type": "string",
      "pattern": "^[A-Z]{3}$",
      "description": "Currency for monetary limits"
    },
    "timestamp": {
      "type": "string",
      "format": "date-time",
      "description": "Event timestamp"
    },
    "metadata": {
      "type": "object",
      "description": "Additional RG data"
    }
  }
}`

// KYCEventSchema defines the schema for KYC verification events
const KYCEventSchema = `{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "title": "NexusGames KYC Event",
  "description": "Schema for KYC verification and compliance events",
  "required": ["player_id", "event_type", "timestamp"],
  "properties": {
    "player_id": {
      "type": "string",
      "description": "Unique player identifier"
    },
    "event_type": {
      "type": "string",
      "enum": ["verification_initiated", "document_uploaded", "document_approved", "document_rejected", "verification_completed", "verification_expired", "pep_check_completed", "sanction_check_completed", "source_of_funds_requested", "source_of_funds_verified"],
      "description": "Type of KYC event"
    },
    "verification_type": {
      "type": "string",
      "enum": ["identity", "address", "age", "source_of_funds", "pep", "sanctions"],
      "description": "Type of verification"
    },
    "document_type": {
      "type": "string",
      "enum": ["passport", "national_id", "driving_license", "utility_bill", "bank_statement", "tax_return"],
      "description": "Type of document submitted"
    },
    "provider": {
      "type": "string",
      "description": "KYC provider name"
    },
    "status": {
      "type": "string",
      "enum": ["pending", "in_review", "approved", "rejected", "expired"],
      "description": "Verification status"
    },
    "rejection_reason": {
      "type": "string",
      "description": "Reason for rejection if applicable"
    },
    "timestamp": {
      "type": "string",
      "format": "date-time",
      "description": "Event timestamp"
    },
    "metadata": {
      "type": "object",
      "description": "Additional KYC data"
    }
  }
}`

// AMLEventSchema defines the schema for AML detection events
const AMLEventSchema = `{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "title": "NexusGames AML Event",
  "description": "Schema for AML detection and suspicious activity events",
  "required": ["player_id", "event_type", "timestamp"],
  "properties": {
    "player_id": {
      "type": "string",
      "description": "Unique player identifier"
    },
    "event_type": {
      "type": "string",
      "enum": ["alert_triggered", "alert_reviewed", "alert_escalated", "alert_dismissed", "sar_filed", "transaction_blocked", "account_frozen"],
      "description": "Type of AML event"
    },
    "alert_type": {
      "type": "string",
      "enum": ["structuring", "round_tripping", "velocity_spike", "jurisdiction_risk", "unusual_pattern", "large_transaction", "dormant_reactivation"],
      "description": "Type of AML alert"
    },
    "risk_score": {
      "type": "number",
      "minimum": 0,
      "maximum": 100,
      "description": "AML risk score"
    },
    "transaction_ids": {
      "type": "array",
      "items": {"type": "string"},
      "description": "Related transaction IDs"
    },
    "amount_flagged": {
      "type": "number",
      "description": "Total amount involved in flagged activity"
    },
    "currency": {
      "type": "string",
      "pattern": "^[A-Z]{3}$",
      "description": "Currency of flagged amount"
    },
    "timestamp": {
      "type": "string",
      "format": "date-time",
      "description": "Event timestamp"
    },
    "metadata": {
      "type": "object",
      "description": "Additional AML data"
    }
  }
}`

// SubjectNames for schema registry
const (
	SubjectGameEvent        = "nexusgames-game-event-value"
	SubjectTransactionEvent = "nexusgames-transaction-event-value"
	SubjectRGEvent          = "nexusgames-rg-event-value"
	SubjectKYCEvent         = "nexusgames-kyc-event-value"
	SubjectAMLEvent         = "nexusgames-aml-event-value"
)

// GetAllSchemas returns a map of subject to schema
func GetAllSchemas() map[string]string {
	return map[string]string{
		SubjectGameEvent:        GameEventSchema,
		SubjectTransactionEvent: TransactionEventSchema,
		SubjectRGEvent:          RGEventSchema,
		SubjectKYCEvent:         KYCEventSchema,
		SubjectAMLEvent:         AMLEventSchema,
	}
}
