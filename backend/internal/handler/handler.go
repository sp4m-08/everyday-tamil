package handler

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/saunok/everyday-tamil/backend/internal/cache"
	"github.com/saunok/everyday-tamil/backend/internal/config"
	"github.com/saunok/everyday-tamil/backend/internal/service"
	"github.com/saunok/everyday-tamil/backend/internal/translate"
)

const requestTimeout = 20 * time.Second

// NewRouter constructs the HTTP router with logging, CORS, timeout, rate limiting, and API/static routes.
func NewRouter(svc *service.Service, cacheStore *cache.Store, cfg config.Config, log *slog.Logger) *gin.Engine {
	if log == nil {
		log = slog.Default()
	}

	r := gin.New()
	r.Use(gin.Recovery())
	r.Use(requestLogger(log))
	r.Use(corsMiddleware(cfg.CORSOrigins))
	r.Use(timeoutMiddleware(requestTimeout))

	r.GET("/healthz", healthzHandler(svc, cacheStore))

	api := r.Group("/api/v1")
	api.Use(rateLimitMiddleware(cacheStore, cfg.RateLimitRPM))
	api.Use(func(c *gin.Context) {
		if c.Request.Method == http.MethodGet {
			c.Header("Cache-Control", "public, max-age=300, stale-while-revalidate=600")
		}
		c.Next()
	})
	api.GET("/categories", func(c *gin.Context) {
		items, err := svc.ListCategories(c.Request.Context())
		if err != nil {
			writeError(c, log, err)
			return
		}
		c.JSON(http.StatusOK, items)
	})
	api.GET("/words", func(c *gin.Context) {
		items, err := svc.ListWords(c.Request.Context(), c.Query("category"), c.Query("q"))
		if err != nil {
			writeError(c, log, err)
			return
		}
		c.JSON(http.StatusOK, items)
	})
	api.GET("/phrases", func(c *gin.Context) {
		items, err := svc.ListPhrases(c.Request.Context(), c.Query("category"), c.Query("q"))
		if err != nil {
			writeError(c, log, err)
			return
		}
		c.JSON(http.StatusOK, items)
	})
	api.POST("/suggestions", func(c *gin.Context) {
		c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 4096)
		var payload struct {
			Kind    string `json:"kind"`
			English string `json:"english"`
			Tamil   string `json:"tamil"`
			Note    string `json:"note"`
		}
		if err := c.ShouldBindJSON(&payload); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
			return
		}
		created, err := svc.CreateSuggestion(c.Request.Context(), payload.Kind, payload.English, payload.Tamil, payload.Note)
		if err != nil {
			writeError(c, log, err)
			return
		}
		log.Info("suggestion submitted", "id", created.ID, "kind", created.Kind)
		c.JSON(http.StatusCreated, created)
	})
	api.POST("/translate", func(c *gin.Context) {
		c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 4096)
		var payload struct {
			Text      string `json:"text"`
			Direction string `json:"direction"`
		}
		if err := c.ShouldBindJSON(&payload); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
			return
		}
		res, err := svc.Translate(c.Request.Context(), payload.Text, payload.Direction)
		if err != nil {
			writeError(c, log, err)
			return
		}
		c.JSON(http.StatusOK, res)
	})
	api.POST("/tts", func(c *gin.Context) {
		c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 2048)
		var payload struct {
			Text string `json:"text"`
		}
		if err := c.ShouldBindJSON(&payload); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
			return
		}
		audioBytes, err := svc.SynthesizeTamil(c.Request.Context(), payload.Text)
		if err != nil {
			writeError(c, log, err)
			return
		}
		c.Header("Cache-Control", "public, max-age=86400")
		c.Data(http.StatusOK, "audio/mpeg", audioBytes)
	})

	audioDir := cfg.AudioDir
	if audioDir == "" {
		audioDir = "./static/audio"
	}
	audio := r.Group("/audio")
	audio.Use(func(c *gin.Context) {
		c.Header("Cache-Control", "public, max-age=31536000, immutable")
		c.Next()
	})
	audio.Static("/", audioDir)

	return r
}

func requestLogger(log *slog.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		start := time.Now()
		c.Next()

		status := c.Writer.Status()
		attrs := []any{
			"method", c.Request.Method,
			"path", c.Request.URL.Path,
			"status", status,
			"latency_ms", time.Since(start).Milliseconds(),
			"ip", c.ClientIP(),
		}
		if len(c.Errors) > 0 {
			attrs = append(attrs, "errors", c.Errors.String())
		}
		if status >= http.StatusInternalServerError {
			log.Error("http request", attrs...)
			return
		}
		log.Info("http request", attrs...)
	}
}

func corsMiddleware(allowedOrigins []string) gin.HandlerFunc {
	allowed := make(map[string]struct{}, len(allowedOrigins))
	allowAll := false
	for _, o := range allowedOrigins {
		if o == "*" {
			allowAll = true
		}
		allowed[o] = struct{}{}
	}

	return func(c *gin.Context) {
		origin := c.GetHeader("Origin")
		if origin != "" {
			if _, ok := allowed[origin]; allowAll || ok {
				if allowAll {
					c.Header("Access-Control-Allow-Origin", "*")
				} else {
					c.Header("Access-Control-Allow-Origin", origin)
					c.Header("Vary", "Origin")
				}
				c.Header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
				c.Header("Access-Control-Allow-Headers", "Content-Type, Authorization")
			}
		}
		if c.Request.Method == http.MethodOptions {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}
		c.Next()
	}
}

func timeoutMiddleware(d time.Duration) gin.HandlerFunc {
	return func(c *gin.Context) {
		ctx, cancel := context.WithTimeout(c.Request.Context(), d)
		defer cancel()
		c.Request = c.Request.WithContext(ctx)
		c.Next()
	}
}

func rateLimitMiddleware(store *cache.Store, rpm int) gin.HandlerFunc {
	return func(c *gin.Context) {
		if store == nil || rpm <= 0 {
			c.Next()
			return
		}
		allowed, remaining := store.Allow(c.Request.Context(), c.ClientIP(), rpm)
		c.Header("X-RateLimit-Remaining", strconv.FormatInt(remaining, 10))
		if !allowed {
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{"error": "rate limit exceeded"})
			return
		}
		c.Next()
	}
}

func healthzHandler(svc *service.Service, store *cache.Store) gin.HandlerFunc {
	return func(c *gin.Context) {
		ctx, cancel := context.WithTimeout(c.Request.Context(), 2*time.Second)
		defer cancel()

		status := http.StatusOK
		overall := "ok"
		dbStatus := "ok"
		if err := svc.Ping(ctx); err != nil {
			status = http.StatusServiceUnavailable
			overall = "degraded"
			dbStatus = "down"
		}

		redisStatus := "ok"
		if store == nil {
			redisStatus = "disabled"
		} else if err := store.Ping(ctx); err != nil {
			redisStatus = "down"
		}

		c.JSON(status, gin.H{
			"status": overall,
			"db":     dbStatus,
			"redis":  redisStatus,
		})
	}
}

func writeError(c *gin.Context, log *slog.Logger, err error) {
	if errors.Is(err, service.ErrInvalidInput) {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if errors.Is(err, translate.ErrUnusableOutput) {
		c.JSON(http.StatusUnprocessableEntity, gin.H{"error": "Could not translate that phrasing cleanly—try rewording slightly."})
		return
	}
	if errors.Is(err, service.ErrTranslateUnavailable) {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "live translation needs SARVAM_API_KEY configured on the server"})
		return
	}
	if errors.Is(err, service.ErrTTSUnavailable) {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "live audio needs SARVAM_API_KEY configured on the server"})
		return
	}
	if errors.Is(err, context.DeadlineExceeded) {
		c.JSON(http.StatusGatewayTimeout, gin.H{"error": "request timeout"})
		return
	}
	log.Error("request failed", "path", c.Request.URL.Path, "err", err)
	c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
}
