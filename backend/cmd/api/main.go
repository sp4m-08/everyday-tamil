package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"
	"github.com/saunok/everyday-tamil/backend/internal/cache"
	"github.com/saunok/everyday-tamil/backend/internal/config"
	"github.com/saunok/everyday-tamil/backend/internal/handler"
	"github.com/saunok/everyday-tamil/backend/internal/repository"
	"github.com/saunok/everyday-tamil/backend/internal/service"
	"github.com/saunok/everyday-tamil/backend/internal/translate"
	"github.com/saunok/everyday-tamil/backend/internal/tts"
)

func main() {
	_ = godotenv.Load("../.env", ".env")

	log := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	slog.SetDefault(log)

	cfg := config.Load()
	if cfg.DatabaseURL == "" {
		log.Error("DATABASE_URL is required")
		os.Exit(1)
	}

	initCtx, initCancel := context.WithTimeout(context.Background(), 10*time.Second)
	pool, err := pgxpool.New(initCtx, cfg.DatabaseURL)
	if err != nil {
		initCancel()
		log.Error("failed to connect to postgres", "err", err)
		os.Exit(1)
	}
	if err := pool.Ping(initCtx); err != nil {
		log.Warn("initial postgres ping failed", "err", err)
	}
	initCancel()
	defer pool.Close()

	cacheStore := cache.New(cfg.RedisURL, 10*time.Minute, log)
	defer cacheStore.Close()

	repo := repository.NewPostgres(pool)
	svc := service.New(repo, cacheStore)
	if cfg.SarvamAPIKey != "" {
		svc.WithTranslator(translate.NewSarvamClient(cfg.SarvamAPIKey))
		svc.WithSynthesizer(tts.NewSarvamClient(cfg.SarvamAPIKey, cfg.SarvamTTSModel, cfg.SarvamTTSSpeaker, cfg.SarvamTTSPace))
	}

	go func() {
		warmCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		svc.WarmCache(warmCtx)
		log.Info("cache warmed")
	}()

	gin.SetMode(gin.ReleaseMode)
	router := handler.NewRouter(svc, cacheStore, cfg, log)

	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           router,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      25 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	quitCtx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	errCh := make(chan error, 1)
	go func() {
		log.Info("api server starting", "addr", srv.Addr)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errCh <- err
		}
		close(errCh)
	}()

	select {
	case err := <-errCh:
		if err != nil {
			log.Error("server failed", "err", err)
			os.Exit(1)
		}
	case <-quitCtx.Done():
		log.Info("shutdown signal received")
		shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer shutdownCancel()
		if err := srv.Shutdown(shutdownCtx); err != nil {
			log.Error("graceful shutdown failed", "err", err)
			os.Exit(1)
		}
		log.Info("server stopped")
	}
}
