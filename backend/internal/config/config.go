package config

import (
	"os"
	"strconv"
	"strings"
)

type Config struct {
	DatabaseURL     string
	RedisURL        string
	SarvamAPIKey    string
	SarvamTTSModel  string
	SarvamTTSSpeaker string
	SarvamTTSPace   float64
	Port            string
	CORSOrigins     []string
	AudioDir        string
	RateLimitRPM    int
}

// Load reads runtime configuration from environment variables with safe defaults.
func Load() Config {
	return Config{
		DatabaseURL:      strings.TrimSpace(os.Getenv("DATABASE_URL")),
		RedisURL:         envOr("REDIS_URL", "redis://localhost:6379"),
		SarvamAPIKey:     strings.TrimSpace(os.Getenv("SARVAM_API_KEY")),
		SarvamTTSModel:   envOr("SARVAM_TTS_MODEL", "bulbul:v4-flash"),
		SarvamTTSSpeaker: envOr("SARVAM_TTS_SPEAKER", "thenmozhi_ta_customer"),
		SarvamTTSPace:    envFloat("SARVAM_TTS_PACE", 1.0),
		Port:             envOr("PORT", "8080"),
		CORSOrigins:      splitCSV(envOr("CORS_ORIGINS", "http://localhost:5173,http://localhost:3000")),
		AudioDir:         envOr("AUDIO_DIR", "./static/audio"),
		RateLimitRPM:     envInt("RATE_LIMIT_RPM", 120),
	}
}

func envOr(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func envInt(key string, fallback int) int {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n > 0 {
			return n
		}
	}
	return fallback
}

func envFloat(key string, fallback float64) float64 {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		if f, err := strconv.ParseFloat(v, 64); err == nil && f > 0 {
			return f
		}
	}
	return fallback
}

func splitCSV(v string) []string {
	parts := strings.Split(v, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if t := strings.TrimSpace(p); t != "" {
			out = append(out, t)
		}
	}
	return out
}
