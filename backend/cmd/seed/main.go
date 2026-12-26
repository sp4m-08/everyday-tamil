package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"
	"github.com/saunok/everyday-tamil/backend/internal/cache"
	"github.com/saunok/everyday-tamil/backend/internal/config"
	"github.com/saunok/everyday-tamil/backend/internal/db"
	"github.com/saunok/everyday-tamil/backend/internal/tts"
)

type WordSeed struct {
	Position         int32  `json:"position"`
	Category         string `json:"category"`
	English          string `json:"english"`
	Tamil            string `json:"tamil"`
	Romanized        string `json:"romanized"`
	Pronunciation    string `json:"pronunciation"`
	ExampleTamil     string `json:"example_tamil"`
	ExampleRomanized string `json:"example_romanized"`
	ExampleEnglish   string `json:"example_english"`
	Verified         bool   `json:"verified"`
}

type PhraseSeed struct {
	Position      int32  `json:"position"`
	Category      string `json:"category"`
	English       string `json:"english"`
	Tamil         string `json:"tamil"`
	Pronunciation string `json:"pronunciation"`
	Verified      bool   `json:"verified"`
}

var categoryNames = map[string]string{
	"greetings":  "Greetings",
	"food":       "Food & Drink",
	"travel":     "Travel",
	"shopping":   "Shopping",
	"numbers":    "Numbers",
	"emergency":  "Emergency",
	"daily-life": "Daily Life",
	"time":       "Time",
}

type DBUpserter interface {
	UpsertCategory(ctx context.Context, arg db.UpsertCategoryParams) (db.Category, error)
	UpsertWord(ctx context.Context, arg db.UpsertWordParams) (int64, error)
	UpsertPhrase(ctx context.Context, arg db.UpsertPhraseParams) (int64, error)
}

type SeedStats struct {
	Categories     int
	Words          int
	Phrases        int
	AudioGenerated int
	AudioSkipped   int
}

func categoryDisplayName(slug string) string {
	if name, ok := categoryNames[slug]; ok {
		return name
	}
	parts := strings.Split(strings.ReplaceAll(slug, "-", " "), " ")
	for i, p := range parts {
		if len(p) > 0 {
			parts[i] = strings.ToUpper(p[:1]) + p[1:]
		}
	}
	return strings.Join(parts, " ")
}

func loadJSON[T any](path string) ([]T, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var out []T
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, err
	}
	return out, nil
}

// RunSeed reads seed JSON, generates/skips MP3 audio (unless skipAudio), upserts rows, and flushes cache.
func RunSeed(
	ctx context.Context,
	queries DBUpserter,
	cacheStore *cache.Store,
	synth tts.Synthesizer,
	seedDir string,
	audioDir string,
	skipAudio bool,
) (SeedStats, error) {
	var stats SeedStats

	words, err := loadJSON[WordSeed](filepath.Join(seedDir, "words.json"))
	if err != nil {
		return stats, fmt.Errorf("load words.json: %w", err)
	}
	phrases, err := loadJSON[PhraseSeed](filepath.Join(seedDir, "phrases.json"))
	if err != nil {
		return stats, fmt.Errorf("load phrases.json: %w", err)
	}

	var manifest *tts.Manifest
	if !skipAudio {
		manifest, err = tts.LoadManifest(audioDir)
		if err != nil {
			return stats, fmt.Errorf("load audio manifest: %w", err)
		}
	}

	catIDs := map[string]int64{}
	ensureCategory := func(slug string) (int64, error) {
		slug = strings.TrimSpace(strings.ToLower(slug))
		if slug == "" {
			return 0, fmt.Errorf("empty category slug")
		}
		if id, ok := catIDs[slug]; ok {
			return id, nil
		}
		cat, err := queries.UpsertCategory(ctx, db.UpsertCategoryParams{
			Slug: slug,
			Name: categoryDisplayName(slug),
		})
		if err != nil {
			return 0, fmt.Errorf("upsert category %q: %w", slug, err)
		}
		catIDs[slug] = cat.ID
		stats.Categories++
		return cat.ID, nil
	}

	for _, w := range words {
		catID, err := ensureCategory(w.Category)
		if err != nil {
			return stats, err
		}
		wordFile := fmt.Sprintf("word-%d.mp3", w.Position)
		exampleFile := fmt.Sprintf("example-%d.mp3", w.Position)

		if !skipAudio {
			gen, err := tts.EnsureAudio(ctx, synth, manifest, audioDir, wordFile, w.Tamil)
			if err != nil {
				return stats, fmt.Errorf("word %d audio: %w", w.Position, err)
			}
			if gen {
				stats.AudioGenerated++
			} else {
				stats.AudioSkipped++
			}

			gen, err = tts.EnsureAudio(ctx, synth, manifest, audioDir, exampleFile, w.ExampleTamil)
			if err != nil {
				return stats, fmt.Errorf("example %d audio: %w", w.Position, err)
			}
			if gen {
				stats.AudioGenerated++
			} else {
				stats.AudioSkipped++
			}
		}

		if _, err := queries.UpsertWord(ctx, db.UpsertWordParams{
			CategoryID:       catID,
			Position:         w.Position,
			English:          w.English,
			Tamil:            w.Tamil,
			Romanized:        w.Romanized,
			Pronunciation:    w.Pronunciation,
			ExampleTamil:     w.ExampleTamil,
			ExampleRomanized: w.ExampleRomanized,
			ExampleEnglish:   w.ExampleEnglish,
			WordAudioUrl:     "/audio/" + wordFile,
			ExampleAudioUrl:  "/audio/" + exampleFile,
			Verified:         w.Verified,
		}); err != nil {
			return stats, fmt.Errorf("upsert word %d: %w", w.Position, err)
		}
		stats.Words++
	}

	for _, p := range phrases {
		catID, err := ensureCategory(p.Category)
		if err != nil {
			return stats, err
		}
		phraseFile := fmt.Sprintf("phrase-%d.mp3", p.Position)

		if !skipAudio {
			gen, err := tts.EnsureAudio(ctx, synth, manifest, audioDir, phraseFile, p.Tamil)
			if err != nil {
				return stats, fmt.Errorf("phrase %d audio: %w", p.Position, err)
			}
			if gen {
				stats.AudioGenerated++
			} else {
				stats.AudioSkipped++
			}
		}

		if _, err := queries.UpsertPhrase(ctx, db.UpsertPhraseParams{
			CategoryID:    catID,
			Position:      p.Position,
			English:       p.English,
			Tamil:         p.Tamil,
			Pronunciation: p.Pronunciation,
			AudioUrl:      "/audio/" + phraseFile,
			Verified:      p.Verified,
		}); err != nil {
			return stats, fmt.Errorf("upsert phrase %d: %w", p.Position, err)
		}
		stats.Phrases++
	}

	if !skipAudio && manifest != nil {
		if err := manifest.Save(); err != nil {
			return stats, fmt.Errorf("save audio manifest: %w", err)
		}
	}

	if cacheStore != nil {
		if err := cacheStore.FlushLists(ctx); err != nil {
			slog.Warn("cache flush after seed failed (continuing)", "err", err)
		}
	}

	return stats, nil
}

func main() {
	_ = godotenv.Load("../.env", ".env")

	seedDir := flag.String("seed-dir", "../seed", "directory containing words.json and phrases.json")
	audioDir := flag.String("audio-dir", "", "output directory for generated MP3 files (defaults to AUDIO_DIR)")
	skipAudio := flag.Bool("skip-audio", false, "skip TTS generation and only upsert database rows")
	flag.Parse()

	log := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	slog.SetDefault(log)

	cfg := config.Load()
	if cfg.DatabaseURL == "" {
		log.Error("DATABASE_URL is required")
		os.Exit(1)
	}
	outAudio := *audioDir
	if outAudio == "" {
		outAudio = cfg.AudioDir
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()

	pool, err := pgxpool.New(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Error("failed to connect to postgres", "err", err)
		os.Exit(1)
	}
	defer pool.Close()

	cacheStore := cache.New(cfg.RedisURL, 10*time.Minute, log)
	defer cacheStore.Close()

	synth := tts.NewSarvamClient(cfg.SarvamAPIKey, cfg.SarvamTTSModel, cfg.SarvamTTSSpeaker, cfg.SarvamTTSPace)

	stats, err := RunSeed(ctx, db.New(pool), cacheStore, synth, *seedDir, outAudio, *skipAudio)
	if err != nil {
		log.Error("seed failed", "err", err)
		os.Exit(1)
	}

	log.Info("seed complete",
		"categories", stats.Categories,
		"words", stats.Words,
		"phrases", stats.Phrases,
		"audio_generated", stats.AudioGenerated,
		"audio_skipped", stats.AudioSkipped,
	)
}
