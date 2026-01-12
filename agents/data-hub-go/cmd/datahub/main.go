package main

import (
	"context"
	"flag"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/nexusgamesplatform/data-hub/internal/api/rest"
	"github.com/nexusgamesplatform/data-hub/internal/audit"
	"github.com/nexusgamesplatform/data-hub/internal/config"
	"github.com/nexusgamesplatform/data-hub/internal/gdpr"
	"github.com/nexusgamesplatform/data-hub/internal/kafka"
	"github.com/nexusgamesplatform/data-hub/internal/metrics"
	"github.com/nexusgamesplatform/data-hub/internal/processor"
	"github.com/nexusgamesplatform/data-hub/internal/storage"
	"go.uber.org/zap"
	"go.uber.org/zap/zapcore"
)

var (
	version   = "1.0.0"
	buildTime = "unknown"
	gitCommit = "unknown"
)

func main() {
	// Parse command line flags
	configPath := flag.String("config", "", "Path to configuration file")
	showVersion := flag.Bool("version", false, "Show version information")
	flag.Parse()

	if *showVersion {
		fmt.Printf("data-hub version %s\n", version)
		fmt.Printf("  Build time: %s\n", buildTime)
		fmt.Printf("  Git commit: %s\n", gitCommit)
		os.Exit(0)
	}

	// Initialize logger
	logger, err := initLogger()
	if err != nil {
		fmt.Fprintf(os.Stderr, "failed to initialize logger: %v\n", err)
		os.Exit(1)
	}
	defer logger.Sync()

	logger.Info("starting data-hub service",
		zap.String("version", version),
		zap.String("build_time", buildTime),
	)

	// Load configuration
	cfg, err := config.Load(*configPath)
	if err != nil {
		logger.Fatal("failed to load configuration", zap.Error(err))
	}

	// Create context with cancellation
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	// Initialize components
	app, err := initializeApp(ctx, cfg, logger)
	if err != nil {
		logger.Fatal("failed to initialize application", zap.Error(err))
	}

	// Setup graceful shutdown
	shutdown := make(chan os.Signal, 1)
	signal.Notify(shutdown, syscall.SIGINT, syscall.SIGTERM)

	// Start servers
	errChan := make(chan error, 2)

	// Start main HTTP server
	mainServer := &http.Server{
		Addr:         cfg.GetServerAddress(),
		Handler:      app.router.Handler(),
		ReadTimeout:  cfg.Server.ReadTimeout,
		WriteTimeout: cfg.Server.WriteTimeout,
		IdleTimeout:  cfg.Server.IdleTimeout,
	}

	go func() {
		logger.Info("starting HTTP server", zap.String("address", cfg.GetServerAddress()))
		if err := mainServer.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			errChan <- fmt.Errorf("HTTP server error: %w", err)
		}
	}()

	// Start metrics server
	if cfg.Metrics.Enabled {
		metricsServer := &http.Server{
			Addr:    cfg.GetMetricsAddress(),
			Handler: app.metrics.Handler(),
		}

		go func() {
			logger.Info("starting metrics server", zap.String("address", cfg.GetMetricsAddress()))
			if err := metricsServer.ListenAndServe(); err != nil && err != http.ErrServerClosed {
				errChan <- fmt.Errorf("metrics server error: %w", err)
			}
		}()
	}

	// Wait for shutdown signal or error
	select {
	case sig := <-shutdown:
		logger.Info("received shutdown signal", zap.String("signal", sig.String()))
	case err := <-errChan:
		logger.Error("server error", zap.Error(err))
	}

	// Graceful shutdown
	logger.Info("initiating graceful shutdown")
	cancel()

	shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer shutdownCancel()

	// Shutdown HTTP server
	if err := mainServer.Shutdown(shutdownCtx); err != nil {
		logger.Error("HTTP server shutdown error", zap.Error(err))
	}

	// Shutdown application components
	if err := app.shutdown(); err != nil {
		logger.Error("application shutdown error", zap.Error(err))
	}

	logger.Info("data-hub service stopped")
}

// App holds all application components
type App struct {
	cfg           *config.Config
	logger        *zap.Logger
	metrics       *metrics.Collector
	auditLogger   *audit.Logger
	kafkaConsumer *kafka.Consumer
	redis         *storage.Redis
	dataLake      *storage.DataLake
	timescale     *storage.TimescaleDB
	gdprProcessor *gdpr.Processor
	exportManager *gdpr.ExportManager
	retentionMgr  *gdpr.RetentionManager
	pipeline      *processor.Pipeline
	router        *rest.Router
}

// initializeApp creates and wires all application components
func initializeApp(ctx context.Context, cfg *config.Config, logger *zap.Logger) (*App, error) {
	app := &App{
		cfg:    cfg,
		logger: logger,
	}

	var err error

	// Initialize metrics collector
	app.metrics = metrics.NewCollector(metrics.CollectorConfig{
		Namespace: "datahub",
	}, logger)
	logger.Info("metrics collector initialized")

	// Initialize audit logger
	app.auditLogger, err = audit.NewLogger(audit.LoggerConfig{
		ServiceName:   "data-hub",
		BufferSize:    10000,
		FlushInterval: time.Second,
		EnableConsole: true,
		EnableFile:    false,
	}, logger)
	if err != nil {
		return nil, fmt.Errorf("failed to create audit logger: %w", err)
	}
	if err := app.auditLogger.Start(); err != nil {
		return nil, fmt.Errorf("failed to start audit logger: %w", err)
	}
	logger.Info("audit logger initialized")

	// Initialize GDPR processor
	app.gdprProcessor = gdpr.NewProcessor(gdpr.ProcessorConfig{
		Salt:       cfg.GDPR.Salt,
		HashLength: 16,
	})
	logger.Info("GDPR processor initialized")

	// Initialize export manager
	app.exportManager = gdpr.NewExportManager(gdpr.ExportConfig{
		RateLimit:  cfg.GDPR.ExportRateLimit,
		ExportTTL:  7 * 24 * time.Hour,
		MaxRecords: 100000,
	}, app.gdprProcessor, logger)
	logger.Info("export manager initialized")

	// Initialize retention manager
	app.retentionMgr = gdpr.NewRetentionManager(gdpr.RetentionConfig{
		DefaultRetentionPeriod: cfg.GDPR.RetentionPeriod,
		AuditRetentionPeriod:   cfg.GDPR.AuditRetention,
		CheckInterval:          24 * time.Hour,
		DryRun:                 false,
	}, logger)
	app.retentionMgr.CreateDefaultPolicies(cfg.GDPR.RetentionPeriod, cfg.GDPR.AuditRetention)
	logger.Info("retention manager initialized")

	// Initialize Kafka consumer (optional - may fail if Kafka not available)
	app.kafkaConsumer, err = kafka.NewConsumer(&cfg.Kafka, logger)
	if err != nil {
		logger.Warn("failed to create Kafka consumer - running without Kafka", zap.Error(err))
		app.kafkaConsumer = nil
	} else {
		logger.Info("Kafka consumer initialized")
	}

	// Initialize Redis (optional)
	app.redis, err = storage.NewRedis(&cfg.Redis, logger)
	if err != nil {
		logger.Warn("failed to create Redis client - running without Redis", zap.Error(err))
		app.redis = nil
	} else {
		logger.Info("Redis client initialized")
	}

	// Initialize DataLake (optional)
	app.dataLake, err = storage.NewDataLake(&cfg.DataLake, logger)
	if err != nil {
		logger.Warn("failed to create DataLake client - running without DataLake", zap.Error(err))
		app.dataLake = nil
	} else {
		logger.Info("DataLake client initialized")
	}

	// Initialize TimescaleDB (optional)
	app.timescale, err = storage.NewTimescaleDB(&cfg.Timescale, logger)
	if err != nil {
		logger.Warn("failed to create TimescaleDB client - running without TimescaleDB", zap.Error(err))
		app.timescale = nil
	} else {
		logger.Info("TimescaleDB client initialized")
	}

	// Initialize window manager
	windowManager := processor.NewWindowManager(processor.WindowConfig{
		Type:         processor.TumblingWindow,
		Size:         1 * time.Minute,
		AllowedDelay: 10 * time.Second,
	})

	// Initialize aggregator
	aggregator := processor.NewAggregator(processor.AggregatorConfig{
		Dimensions:      []string{"event_type", "game_id", "currency"},
		TimeGranularity: 1 * time.Minute,
		TTL:             1 * time.Hour,
	})

	// Initialize pipeline (only if Kafka is available)
	if app.kafkaConsumer != nil {
		app.pipeline = processor.NewPipeline(
			app.kafkaConsumer,
			windowManager,
			aggregator,
			app.redis,
			app.dataLake,
			app.timescale,
			app.gdprProcessor,
			app.auditLogger,
			app.metrics,
			logger,
			processor.PipelineConfig{
				Workers:         4,
				BufferSize:      10000,
				ProcessTimeout:  30 * time.Second,
				EnableRedis:     app.redis != nil,
				EnableDataLake:  app.dataLake != nil,
				EnableTimescale: app.timescale != nil,
			},
		)

		if err := app.pipeline.Start(ctx); err != nil {
			logger.Warn("failed to start pipeline", zap.Error(err))
		} else {
			logger.Info("pipeline started")
		}
	}

	// Initialize REST router
	app.router = rest.NewRouter(
		rest.RouterConfig{
			ReadTimeout:  cfg.Server.ReadTimeout,
			WriteTimeout: cfg.Server.WriteTimeout,
			IdleTimeout:  cfg.Server.IdleTimeout,
		},
		app.pipeline,
		app.gdprProcessor,
		app.exportManager,
		app.retentionMgr,
		app.auditLogger,
		app.metrics,
		logger,
	)
	logger.Info("REST router initialized")

	return app, nil
}

// shutdown gracefully shuts down all components
func (app *App) shutdown() error {
	app.logger.Info("shutting down application components")

	// Stop pipeline
	if app.pipeline != nil {
		if err := app.pipeline.Stop(); err != nil {
			app.logger.Error("failed to stop pipeline", zap.Error(err))
		}
	}

	// Stop retention manager
	if app.retentionMgr != nil {
		app.retentionMgr.Stop()
	}

	// Stop audit logger
	if app.auditLogger != nil {
		if err := app.auditLogger.Stop(); err != nil {
			app.logger.Error("failed to stop audit logger", zap.Error(err))
		}
	}

	// Close storage connections
	if app.redis != nil {
		if err := app.redis.Close(); err != nil {
			app.logger.Error("failed to close Redis", zap.Error(err))
		}
	}

	if app.dataLake != nil {
		if err := app.dataLake.Close(); err != nil {
			app.logger.Error("failed to close DataLake", zap.Error(err))
		}
	}

	if app.timescale != nil {
		if err := app.timescale.Close(); err != nil {
			app.logger.Error("failed to close TimescaleDB", zap.Error(err))
		}
	}

	return nil
}

// initLogger creates a production-ready zap logger
func initLogger() (*zap.Logger, error) {
	config := zap.Config{
		Level:       zap.NewAtomicLevelAt(zap.InfoLevel),
		Development: false,
		Encoding:    "json",
		EncoderConfig: zapcore.EncoderConfig{
			TimeKey:        "timestamp",
			LevelKey:       "level",
			NameKey:        "logger",
			CallerKey:      "caller",
			FunctionKey:    zapcore.OmitKey,
			MessageKey:     "message",
			StacktraceKey:  "stacktrace",
			LineEnding:     zapcore.DefaultLineEnding,
			EncodeLevel:    zapcore.LowercaseLevelEncoder,
			EncodeTime:     zapcore.ISO8601TimeEncoder,
			EncodeDuration: zapcore.MillisDurationEncoder,
			EncodeCaller:   zapcore.ShortCallerEncoder,
		},
		OutputPaths:      []string{"stdout"},
		ErrorOutputPaths: []string{"stderr"},
	}

	return config.Build()
}
