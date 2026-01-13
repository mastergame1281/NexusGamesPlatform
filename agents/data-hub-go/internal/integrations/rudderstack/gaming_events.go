package rudderstack

import (
	"time"
)

// GamingEventMapper maps NexusGames events to RudderStack format
// This enables routing to PostHog, Mixpanel, Amplitude, and other destinations
type GamingEventMapper struct {
	client *Client
}

// NewGamingEventMapper creates a new gaming event mapper
func NewGamingEventMapper(client *Client) *GamingEventMapper {
	return &GamingEventMapper{client: client}
}

// GameSessionEvent represents a game session event
type GameSessionEvent struct {
	PlayerHash  string
	SessionHash string
	GameID      string
	GameType    string
	Provider    string
	Duration    time.Duration
	BetsPlaced  int
	TotalWager  float64
	TotalWin    float64
	Currency    string
	IPCountry   string
	Timestamp   time.Time
}

// TrackGameSession sends game session event to RudderStack
func (m *GamingEventMapper) TrackGameSession(event GameSessionEvent) error {
	props := map[string]interface{}{
		"game_id":     event.GameID,
		"game_type":   event.GameType,
		"provider":    event.Provider,
		"duration_ms": event.Duration.Milliseconds(),
		"bets_placed": event.BetsPlaced,
		"total_wager": event.TotalWager,
		"total_win":   event.TotalWin,
		"net_result":  event.TotalWin - event.TotalWager,
		"currency":    event.Currency,
		"ip_country":  event.IPCountry,
	}

	return m.client.TrackAnonymous(event.PlayerHash, "Game Session Completed", props)
}

// DepositEvent represents a deposit event
type DepositEvent struct {
	PlayerHash    string
	TransactionID string
	Amount        float64
	Currency      string
	PaymentMethod string
	IsFirstDeposit bool
	IPCountry     string
	Timestamp     time.Time
}

// TrackDeposit sends deposit event to RudderStack
func (m *GamingEventMapper) TrackDeposit(event DepositEvent) error {
	eventName := "Deposit Made"
	if event.IsFirstDeposit {
		eventName = "First Deposit"
	}

	props := map[string]interface{}{
		"transaction_id":   event.TransactionID,
		"amount":           event.Amount,
		"currency":         event.Currency,
		"payment_method":   event.PaymentMethod,
		"is_first_deposit": event.IsFirstDeposit,
		"ip_country":       event.IPCountry,
	}

	return m.client.TrackAnonymous(event.PlayerHash, eventName, props)
}

// WithdrawalEvent represents a withdrawal event
type WithdrawalEvent struct {
	PlayerHash       string
	TransactionID    string
	Amount           float64
	Currency         string
	WithdrawalMethod string
	Status           string
	IPCountry        string
	Timestamp        time.Time
}

// TrackWithdrawal sends withdrawal event to RudderStack
func (m *GamingEventMapper) TrackWithdrawal(event WithdrawalEvent) error {
	props := map[string]interface{}{
		"transaction_id":    event.TransactionID,
		"amount":            event.Amount,
		"currency":          event.Currency,
		"withdrawal_method": event.WithdrawalMethod,
		"status":            event.Status,
		"ip_country":        event.IPCountry,
	}

	return m.client.TrackAnonymous(event.PlayerHash, "Withdrawal Requested", props)
}

// BetEvent represents a single bet event
type BetEvent struct {
	PlayerHash  string
	SessionHash string
	BetID       string
	GameID      string
	GameType    string
	Stake       float64
	WinAmount   float64
	Currency    string
	Outcome     string // "win", "loss", "push"
	Multiplier  float64
	IPCountry   string
	Timestamp   time.Time
}

// TrackBet sends bet event to RudderStack
func (m *GamingEventMapper) TrackBet(event BetEvent) error {
	props := map[string]interface{}{
		"bet_id":       event.BetID,
		"session_hash": event.SessionHash,
		"game_id":      event.GameID,
		"game_type":    event.GameType,
		"stake":        event.Stake,
		"win_amount":   event.WinAmount,
		"net_result":   event.WinAmount - event.Stake,
		"currency":     event.Currency,
		"outcome":      event.Outcome,
		"multiplier":   event.Multiplier,
		"ip_country":   event.IPCountry,
	}

	return m.client.TrackAnonymous(event.PlayerHash, "Bet Placed", props)
}

// BonusEvent represents a bonus event
type BonusEvent struct {
	PlayerHash   string
	BonusID      string
	BonusType    string
	Amount       float64
	Currency     string
	WagerReq     float64
	ExpiryDays   int
	TriggerEvent string
	IPCountry    string
	Timestamp    time.Time
}

// TrackBonus sends bonus event to RudderStack
func (m *GamingEventMapper) TrackBonus(event BonusEvent) error {
	props := map[string]interface{}{
		"bonus_id":      event.BonusID,
		"bonus_type":    event.BonusType,
		"amount":        event.Amount,
		"currency":      event.Currency,
		"wager_req":     event.WagerReq,
		"expiry_days":   event.ExpiryDays,
		"trigger_event": event.TriggerEvent,
		"ip_country":    event.IPCountry,
	}

	return m.client.TrackAnonymous(event.PlayerHash, "Bonus Awarded", props)
}

// RGInterventionEvent represents a responsible gaming intervention
type RGInterventionEvent struct {
	PlayerHash      string
	InterventionType string // "reality_check", "deposit_limit", "loss_limit", "session_limit", "cool_off", "self_exclusion"
	TriggerReason   string
	RiskScore       float64
	ActionTaken     string
	IPCountry       string
	Timestamp       time.Time
}

// TrackRGIntervention sends RG intervention event to RudderStack
func (m *GamingEventMapper) TrackRGIntervention(event RGInterventionEvent) error {
	props := map[string]interface{}{
		"intervention_type": event.InterventionType,
		"trigger_reason":    event.TriggerReason,
		"risk_score":        event.RiskScore,
		"action_taken":      event.ActionTaken,
		"ip_country":        event.IPCountry,
	}

	return m.client.TrackAnonymous(event.PlayerHash, "RG Intervention", props)
}

// KYCEvent represents a KYC verification event
type KYCEvent struct {
	PlayerHash       string
	VerificationType string // "document", "address", "source_of_funds", "pep_check"
	Status           string // "pending", "approved", "rejected"
	Provider         string
	DocumentType     string
	RejectionReason  string
	Timestamp        time.Time
}

// TrackKYC sends KYC event to RudderStack
func (m *GamingEventMapper) TrackKYC(event KYCEvent) error {
	props := map[string]interface{}{
		"verification_type": event.VerificationType,
		"status":            event.Status,
		"provider":          event.Provider,
		"document_type":     event.DocumentType,
	}

	if event.RejectionReason != "" {
		props["rejection_reason"] = event.RejectionReason
	}

	return m.client.TrackAnonymous(event.PlayerHash, "KYC Verification", props)
}

// RegistrationEvent represents a player registration event
type RegistrationEvent struct {
	PlayerHash      string
	RegistrationType string // "full", "quick", "social"
	ReferralCode    string
	MarketingSource string
	IPCountry       string
	DeviceType      string
	Timestamp       time.Time
}

// TrackRegistration sends registration event to RudderStack
func (m *GamingEventMapper) TrackRegistration(event RegistrationEvent) error {
	props := map[string]interface{}{
		"registration_type": event.RegistrationType,
		"ip_country":        event.IPCountry,
		"device_type":       event.DeviceType,
	}

	if event.ReferralCode != "" {
		props["referral_code"] = event.ReferralCode
	}
	if event.MarketingSource != "" {
		props["marketing_source"] = event.MarketingSource
	}

	return m.client.TrackAnonymous(event.PlayerHash, "Player Registered", props)
}

// LoginEvent represents a login event
type LoginEvent struct {
	PlayerHash  string
	SessionHash string
	LoginMethod string // "password", "sso", "biometric", "magic_link"
	DeviceType  string
	IPCountry   string
	IsNewDevice bool
	Timestamp   time.Time
}

// TrackLogin sends login event to RudderStack
func (m *GamingEventMapper) TrackLogin(event LoginEvent) error {
	props := map[string]interface{}{
		"session_hash":  event.SessionHash,
		"login_method":  event.LoginMethod,
		"device_type":   event.DeviceType,
		"ip_country":    event.IPCountry,
		"is_new_device": event.IsNewDevice,
	}

	return m.client.TrackAnonymous(event.PlayerHash, "Player Logged In", props)
}

// LimitSetEvent represents a player setting a limit
type LimitSetEvent struct {
	PlayerHash   string
	LimitType    string  // "deposit", "loss", "wager", "session", "cool_off"
	LimitValue   float64
	LimitPeriod  string  // "daily", "weekly", "monthly"
	PreviousValue float64
	Currency     string
	IPCountry    string
	Timestamp    time.Time
}

// TrackLimitSet sends limit set event to RudderStack
func (m *GamingEventMapper) TrackLimitSet(event LimitSetEvent) error {
	props := map[string]interface{}{
		"limit_type":     event.LimitType,
		"limit_value":    event.LimitValue,
		"limit_period":   event.LimitPeriod,
		"previous_value": event.PreviousValue,
		"currency":       event.Currency,
		"ip_country":     event.IPCountry,
	}

	return m.client.TrackAnonymous(event.PlayerHash, "Limit Set", props)
}
