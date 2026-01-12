package rest

import (
	"encoding/json"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/nexusgamesplatform/data-hub/internal/audit"
	"github.com/nexusgamesplatform/data-hub/internal/gdpr"
	"github.com/nexusgamesplatform/data-hub/internal/metrics"
	"github.com/nexusgamesplatform/data-hub/internal/processor"
	"go.uber.org/zap"
)

// RouterConfig holds router configuration
type RouterConfig struct {
	ReadTimeout  time.Duration
	WriteTimeout time.Duration
	IdleTimeout  time.Duration
}

// Router wraps chi router with dependencies
type Router struct {
	chi           *chi.Mux
	config        RouterConfig
	pipeline      *processor.Pipeline
	gdprProcessor *gdpr.Processor
	exportManager *gdpr.ExportManager
	retentionMgr  *gdpr.RetentionManager
	auditLogger   *audit.Logger
	metrics       *metrics.Collector
	logger        *zap.Logger
	startTime     time.Time
}

// NewRouter creates a new REST router
func NewRouter(
	cfg RouterConfig,
	pipeline *processor.Pipeline,
	gdprProcessor *gdpr.Processor,
	exportManager *gdpr.ExportManager,
	retentionMgr *gdpr.RetentionManager,
	auditLogger *audit.Logger,
	metricsCollector *metrics.Collector,
	logger *zap.Logger,
) *Router {
	r := &Router{
		chi:           chi.NewRouter(),
		config:        cfg,
		pipeline:      pipeline,
		gdprProcessor: gdprProcessor,
		exportManager: exportManager,
		retentionMgr:  retentionMgr,
		auditLogger:   auditLogger,
		metrics:       metricsCollector,
		logger:        logger,
		startTime:     time.Now(),
	}

	r.setupMiddleware()
	r.setupRoutes()

	return r
}

// setupMiddleware configures middleware
func (r *Router) setupMiddleware() {
	r.chi.Use(middleware.RequestID)
	r.chi.Use(middleware.RealIP)
	r.chi.Use(middleware.Logger)
	r.chi.Use(middleware.Recoverer)
	r.chi.Use(middleware.Timeout(60 * time.Second))
	r.chi.Use(middleware.Compress(5))

	// Custom metrics middleware
	r.chi.Use(r.metricsMiddleware)
}

// metricsMiddleware records request metrics
func (r *Router) metricsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
		start := time.Now()
		ww := middleware.NewWrapResponseWriter(w, req.ProtoMajor)
		next.ServeHTTP(ww, req)
		duration := time.Since(start)

		r.logger.Debug("request completed",
			zap.String("method", req.Method),
			zap.String("path", req.URL.Path),
			zap.Int("status", ww.Status()),
			zap.Duration("duration", duration),
		)
	})
}

// setupRoutes configures all routes
func (r *Router) setupRoutes() {
	// Health check endpoints
	r.chi.Get("/health", r.healthHandler)
	r.chi.Get("/ready", r.readyHandler)
	r.chi.Get("/live", r.liveHandler)

	// API v1 routes
	r.chi.Route("/api/v1", func(router chi.Router) {
		// Health endpoint
		router.Get("/health", r.healthHandler)

		// Pipeline stats
		router.Get("/stats", r.statsHandler)
		router.Get("/stats/windows", r.windowStatsHandler)
		router.Get("/stats/aggregations", r.aggregationStatsHandler)

		// GDPR endpoints
		router.Route("/gdpr", func(gdprRouter chi.Router) {
			// Data export (Art. 20)
			gdprRouter.Post("/export", r.createExportHandler)
			gdprRouter.Get("/export/{requestId}", r.getExportHandler)
			gdprRouter.Get("/export/{requestId}/download", r.downloadExportHandler)

			// Data deletion (Art. 17)
			gdprRouter.Post("/delete", r.deleteDataHandler)

			// Retention policies
			gdprRouter.Get("/retention", r.getRetentionPoliciesHandler)
		})

		// Audit endpoints
		router.Route("/audit", func(auditRouter chi.Router) {
			auditRouter.Get("/stats", r.auditStatsHandler)
		})
	})
}

// Handler returns the chi router as http.Handler
func (r *Router) Handler() http.Handler {
	return r.chi
}

// healthHandler returns service health status
func (r *Router) healthHandler(w http.ResponseWriter, req *http.Request) {
	var pipelineHealth processor.PipelineHealth
	if r.pipeline != nil {
		pipelineHealth = r.pipeline.Health()
	}

	health := HealthResponse{
		Status:    "healthy",
		Timestamp: time.Now().UTC(),
		Version:   "1.0.0",
		Uptime:    time.Since(r.startTime).String(),
		Components: ComponentHealth{
			Pipeline: pipelineHealth.Healthy,
			Audit:    r.auditLogger != nil && r.auditLogger.IsRunning(),
		},
	}

	if !pipelineHealth.Healthy {
		health.Status = "degraded"
		w.WriteHeader(http.StatusServiceUnavailable)
	}

	r.respondJSON(w, http.StatusOK, health)
}

// readyHandler returns readiness status
func (r *Router) readyHandler(w http.ResponseWriter, req *http.Request) {
	if r.pipeline == nil || !r.pipeline.IsRunning() {
		r.respondJSON(w, http.StatusServiceUnavailable, map[string]string{
			"status": "not_ready",
			"reason": "pipeline not running",
		})
		return
	}

	r.respondJSON(w, http.StatusOK, map[string]string{"status": "ready"})
}

// liveHandler returns liveness status
func (r *Router) liveHandler(w http.ResponseWriter, req *http.Request) {
	r.respondJSON(w, http.StatusOK, map[string]string{"status": "alive"})
}

// statsHandler returns pipeline statistics
func (r *Router) statsHandler(w http.ResponseWriter, req *http.Request) {
	if r.pipeline == nil {
		r.respondError(w, http.StatusServiceUnavailable, "pipeline not initialized")
		return
	}

	stats := r.pipeline.Stats()
	r.respondJSON(w, http.StatusOK, stats)
}

// windowStatsHandler returns window statistics
func (r *Router) windowStatsHandler(w http.ResponseWriter, req *http.Request) {
	if r.pipeline == nil {
		r.respondError(w, http.StatusServiceUnavailable, "pipeline not initialized")
		return
	}

	stats := r.pipeline.Stats()
	r.respondJSON(w, http.StatusOK, stats.WindowStats)
}

// aggregationStatsHandler returns aggregation statistics
func (r *Router) aggregationStatsHandler(w http.ResponseWriter, req *http.Request) {
	if r.pipeline == nil {
		r.respondError(w, http.StatusServiceUnavailable, "pipeline not initialized")
		return
	}

	stats := r.pipeline.Stats()
	r.respondJSON(w, http.StatusOK, stats.AggregatorStats)
}

// createExportHandler creates a GDPR data export request
func (r *Router) createExportHandler(w http.ResponseWriter, req *http.Request) {
	if r.exportManager == nil {
		r.respondError(w, http.StatusServiceUnavailable, "export manager not initialized")
		return
	}

	var request ExportCreateRequest
	if err := json.NewDecoder(req.Body).Decode(&request); err != nil {
		r.respondError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	if request.PlayerID == "" {
		r.respondError(w, http.StatusBadRequest, "player_id is required")
		return
	}

	format := gdpr.ExportFormatJSON
	if request.Format == "csv" {
		format = gdpr.ExportFormatCSV
	}

	exportReq, err := r.exportManager.CreateExportRequest(request.PlayerID, format)
	if err != nil {
		r.logger.Error("failed to create export request", zap.Error(err))
		r.respondError(w, http.StatusInternalServerError, "failed to create export request")
		return
	}

	// Process async
	go func() {
		if err := r.exportManager.ProcessExportRequest(req.Context(), exportReq.ID); err != nil {
			r.logger.Error("failed to process export request", zap.Error(err))
		}
	}()

	r.metrics.IncrementGDPRRequest("export", "created")
	r.respondJSON(w, http.StatusAccepted, exportReq)
}

// getExportHandler retrieves an export request status
func (r *Router) getExportHandler(w http.ResponseWriter, req *http.Request) {
	if r.exportManager == nil {
		r.respondError(w, http.StatusServiceUnavailable, "export manager not initialized")
		return
	}

	requestID := chi.URLParam(req, "requestId")
	exportReq, exists := r.exportManager.GetExportRequest(requestID)
	if !exists {
		r.respondError(w, http.StatusNotFound, "export request not found")
		return
	}

	r.respondJSON(w, http.StatusOK, exportReq)
}

// downloadExportHandler downloads export data
func (r *Router) downloadExportHandler(w http.ResponseWriter, req *http.Request) {
	if r.exportManager == nil {
		r.respondError(w, http.StatusServiceUnavailable, "export manager not initialized")
		return
	}

	requestID := chi.URLParam(req, "requestId")
	exportReq, exists := r.exportManager.GetExportRequest(requestID)
	if !exists {
		r.respondError(w, http.StatusNotFound, "export request not found")
		return
	}

	if exportReq.Status != gdpr.ExportStatusCompleted {
		r.respondError(w, http.StatusConflict, "export not ready for download")
		return
	}

	// In production, this would stream the file from S3/storage
	r.respondJSON(w, http.StatusOK, map[string]string{
		"message": "download would be served here",
		"status":  string(exportReq.Status),
	})
}

// deleteDataHandler handles GDPR deletion requests
func (r *Router) deleteDataHandler(w http.ResponseWriter, req *http.Request) {
	var request DeleteDataRequest
	if err := json.NewDecoder(req.Body).Decode(&request); err != nil {
		r.respondError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	if request.PlayerID == "" {
		r.respondError(w, http.StatusBadRequest, "player_id is required")
		return
	}

	// In production, this would trigger data deletion across all stores
	r.metrics.IncrementGDPRRequest("deletion", "requested")

	r.respondJSON(w, http.StatusAccepted, map[string]string{
		"status":    "accepted",
		"message":   "deletion request queued",
		"player_id": request.PlayerID,
	})
}

// getRetentionPoliciesHandler returns retention policy status
func (r *Router) getRetentionPoliciesHandler(w http.ResponseWriter, req *http.Request) {
	if r.retentionMgr == nil {
		r.respondError(w, http.StatusServiceUnavailable, "retention manager not initialized")
		return
	}

	policies := r.retentionMgr.GetPolicyStatus()
	r.respondJSON(w, http.StatusOK, policies)
}

// auditStatsHandler returns audit logger statistics
func (r *Router) auditStatsHandler(w http.ResponseWriter, req *http.Request) {
	if r.auditLogger == nil {
		r.respondError(w, http.StatusServiceUnavailable, "audit logger not initialized")
		return
	}

	stats := r.auditLogger.Stats()
	r.respondJSON(w, http.StatusOK, stats)
}

// respondJSON sends a JSON response
func (r *Router) respondJSON(w http.ResponseWriter, status int, data interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(data); err != nil {
		r.logger.Error("failed to encode response", zap.Error(err))
	}
}

// respondError sends an error response
func (r *Router) respondError(w http.ResponseWriter, status int, message string) {
	r.respondJSON(w, status, ErrorResponse{
		Error:   http.StatusText(status),
		Message: message,
	})
}

// Request/Response types

// HealthResponse represents the health check response
type HealthResponse struct {
	Status     string          `json:"status"`
	Timestamp  time.Time       `json:"timestamp"`
	Version    string          `json:"version"`
	Uptime     string          `json:"uptime"`
	Components ComponentHealth `json:"components"`
}

// ComponentHealth holds component health status
type ComponentHealth struct {
	Pipeline bool `json:"pipeline"`
	Audit    bool `json:"audit"`
}

// ErrorResponse represents an error response
type ErrorResponse struct {
	Error   string `json:"error"`
	Message string `json:"message"`
}

// ExportCreateRequest represents a GDPR export request
type ExportCreateRequest struct {
	PlayerID string `json:"player_id"`
	Format   string `json:"format,omitempty"`
}

// DeleteDataRequest represents a GDPR deletion request
type DeleteDataRequest struct {
	PlayerID string `json:"player_id"`
	Reason   string `json:"reason,omitempty"`
}
