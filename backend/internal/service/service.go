package service

import (
	"context"
	"encoding/json"
	"errors"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/saunok/everyday-tamil/backend/internal/cache"
	"github.com/saunok/everyday-tamil/backend/internal/db"
	"github.com/saunok/everyday-tamil/backend/internal/repository"
)

var (
	// ErrInvalidInput indicates malformed category slug or search query parameters.
	ErrInvalidInput = errors.New("invalid input")
	categoryRegex   = regexp.MustCompile(`^[a-z0-9-]*$`)
)

// Service coordinates vocabulary reads, input validation, and Redis cache-aside lookup.
type Service struct {
	repo  repository.Repository
	cache *cache.Store
}

// New creates a Service backed by repo and an optional cacheStore (may be nil).
func New(repo repository.Repository, cacheStore *cache.Store) *Service {
	return &Service{repo: repo, cache: cacheStore}
}

// Ping checks connectivity to the underlying database.
func (s *Service) Ping(ctx context.Context) error {
	return s.repo.Ping(ctx)
}

// WarmCache pre-populates Redis with full list endpoints so cold visits avoid Neon latency.
func (s *Service) WarmCache(ctx context.Context) {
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
