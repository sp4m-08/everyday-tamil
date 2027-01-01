package service

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"regexp"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/saunok/everyday-tamil/backend/internal/cache"
	"github.com/saunok/everyday-tamil/backend/internal/db"
	"github.com/saunok/everyday-tamil/backend/internal/repository"
	"github.com/saunok/everyday-tamil/backend/internal/translate"
	"github.com/saunok/everyday-tamil/backend/internal/tts"
)

var (
	// ErrInvalidInput indicates malformed category slug or search query parameters.
	ErrInvalidInput = errors.New("invalid input")
	// ErrTranslateUnavailable indicates no live translation provider is configured.
	ErrTranslateUnavailable = errors.New("translation service unavailable")
	// ErrTTSUnavailable indicates no live TTS provider is configured.
	ErrTTSUnavailable = errors.New("audio synthesis unavailable")
	categoryRegex     = regexp.MustCompile(`^[a-z0-9-]*$`)
)

// Service coordinates vocabulary reads, input validation, and Redis cache-aside lookup.
type Service struct {
	repo        repository.Repository
	cache       *cache.Store
	translator  translate.Translator
	synthesizer tts.Synthesizer
}

// New creates a Service backed by repo and an optional cacheStore (may be nil).
func New(repo repository.Repository, cacheStore *cache.Store) *Service {
	return &Service{repo: repo, cache: cacheStore}
}

// WithTranslator attaches an optional translation provider to the service.
func (s *Service) WithTranslator(tr translate.Translator) *Service {
	s.translator = tr
	return s
}

// WithSynthesizer attaches an optional TTS provider for dynamic spoken-Tamil playback.
func (s *Service) WithSynthesizer(sy tts.Synthesizer) *Service {
	s.synthesizer = sy
	return s
}

// Ping checks connectivity to the underlying database.
func (s *Service) Ping(ctx context.Context) error {
	return s.repo.Ping(ctx)
}

// WarmCache flushes stale list keys and pre-populates Redis so deploys serve fresh Neon data.
func (s *Service) WarmCache(ctx context.Context) {
	if s.cache != nil {
		_ = s.cache.FlushLists(ctx)
	}
	_, _ = s.ListCategories(ctx)
	_, _ = s.ListWords(ctx, "", "")
	_, _ = s.ListPhrases(ctx, "", "")
}

// ListCategories returns all vocabulary categories, using cache-aside when available.
func (s *Service) ListCategories(ctx context.Context) ([]db.Category, error) {
	key := cache.ListKey("categories", "", "")
	return cachedList(ctx, s.cache, key, s.repo.ListCategories)
}

// ListWords returns words filtered by category slug and search query, using cache-aside when available.
func (s *Service) ListWords(ctx context.Context, category, q string) ([]db.ListWordsRow, error) {
	category, q, err := validateListParams(category, q)
	if err != nil {
		return nil, err
	}
	key := cache.ListKey("words", category, q)
	return cachedList(ctx, s.cache, key, func(ctx context.Context) ([]db.ListWordsRow, error) {
		return s.repo.ListWords(ctx, db.ListWordsParams{Category: category, Q: q})
	})
}

// ListPhrases returns phrases filtered by category slug and search query, using cache-aside when available.
func (s *Service) ListPhrases(ctx context.Context, category, q string) ([]db.ListPhrasesRow, error) {
	category, q, err := validateListParams(category, q)
	if err != nil {
		return nil, err
	}
	key := cache.ListKey("phrases", category, q)
	return cachedList(ctx, s.cache, key, func(ctx context.Context) ([]db.ListPhrasesRow, error) {
		return s.repo.ListPhrases(ctx, db.ListPhrasesParams{Category: category, Q: q})
	})
}

// CreateSuggestion validates and saves a user-submitted word or phrase suggestion.
func (s *Service) CreateSuggestion(ctx context.Context, kind, english, tamil, note string) (db.Suggestion, error) {
	kind = strings.TrimSpace(strings.ToLower(kind))
	if kind != "word" && kind != "phrase" {
		return db.Suggestion{}, ErrInvalidInput
	}
	english = strings.TrimSpace(english)
	if l := utf8.RuneCountInString(english); l < 2 || l > 120 {
		return db.Suggestion{}, ErrInvalidInput
	}
	tamil = strings.TrimSpace(tamil)
	if utf8.RuneCountInString(tamil) > 160 {
		return db.Suggestion{}, ErrInvalidInput
	}
	note = strings.TrimSpace(note)
	if utf8.RuneCountInString(note) > 280 {
		return db.Suggestion{}, ErrInvalidInput
	}
	return s.repo.CreateSuggestion(ctx, db.CreateSuggestionParams{
		Kind:    kind,
		English: english,
		Tamil:   tamil,
		Note:    note,
	})
}

// Translate translates between English and spoken Tamil with Redis caching to minimize API credit usage.
func (s *Service) Translate(ctx context.Context, text, direction string) (translate.Result, error) {
	direction = strings.TrimSpace(strings.ToLower(direction))
	if direction != "en-to-ta" && direction != "ta-to-en" {
		return translate.Result{}, ErrInvalidInput
	}
	text = strings.TrimSpace(text)
	if n := utf8.RuneCountInString(text); n < 1 || n > 300 {
		return translate.Result{}, ErrInvalidInput
	}

	sum := sha256.Sum256([]byte(direction + "|" + strings.ToLower(text)))
	cacheKey := "tr:v11:" + hex.EncodeToString(sum[:])
	if s.cache != nil {
		if raw, ok := s.cache.Get(ctx, cacheKey); ok {
			var cached translate.Result
			if err := json.Unmarshal(raw, &cached); err == nil && cached.TranslatedText != "" {
				cached.Cached = true
				return cached, nil
			}
		}
	}

	if s.translator == nil {
		return translate.Result{}, ErrTranslateUnavailable
	}
	res, err := s.translator.Translate(ctx, text, direction)
	if err != nil {
		if errors.Is(err, translate.ErrUnavailable) {
			return translate.Result{}, ErrTranslateUnavailable
		}
		return translate.Result{}, err
	}

	if s.cache != nil {
		if raw, err := json.Marshal(res); err == nil {
			s.cache.SetWithTTL(ctx, cacheKey, raw, 24*time.Hour)
		}
	}
	return res, nil
}

// SynthesizeTamil returns MP3 bytes for Tamil script input, caching audio in Redis for 24h.
func (s *Service) SynthesizeTamil(ctx context.Context, text string) ([]byte, error) {
	text = strings.TrimSpace(text)
	if n := utf8.RuneCountInString(text); n < 1 || n > 300 {
		return nil, ErrInvalidInput
	}
	if !hasTamilRune(text) {
		return nil, ErrInvalidInput
	}
	if s.synthesizer == nil {
		return nil, ErrTTSUnavailable
	}

	cacheKey := "tts:v1:" + tts.ContentHash(text, s.synthesizer.Speaker(), s.synthesizer.Model())
	if s.cache != nil {
		if audio, ok := s.cache.Get(ctx, cacheKey); ok && len(audio) > 0 {
			return audio, nil
		}
	}

	audio, err := s.synthesizer.Synthesize(ctx, text)
	if err != nil {
		return nil, err
	}
	if s.cache != nil && len(audio) > 0 && len(audio) <= 512<<10 {
		s.cache.SetWithTTL(ctx, cacheKey, audio, 24*time.Hour)
	}
	return audio, nil
}

func hasTamilRune(s string) bool {
	for _, r := range s {
		if unicode.In(r, unicode.Tamil) {
			return true
		}
	}
	return false
}

func validateListParams(category, q string) (string, string, error) {
	category = strings.TrimSpace(category)
	if len(category) > 64 || !categoryRegex.MatchString(category) {
		return "", "", ErrInvalidInput
	}
	q = strings.TrimSpace(q)
	if len(q) > 100 {
		return "", "", ErrInvalidInput
	}
	return category, q, nil
}

func cachedList[T any](ctx context.Context, store *cache.Store, key string, fetch func(context.Context) ([]T, error)) ([]T, error) {
	if store != nil {
		if raw, ok := store.Get(ctx, key); ok {
			var items []T
			if err := json.Unmarshal(raw, &items); err == nil {
				if items == nil {
					items = []T{}
				}
				return items, nil
			}
		}
	}

	items, err := fetch(ctx)
	if err != nil {
		return nil, err
	}
	if items == nil {
		items = []T{}
	}

	if store != nil {
		if raw, err := json.Marshal(items); err == nil {
			store.Set(ctx, key, raw)
		}
	}
	return items, nil
}
