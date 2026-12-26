package repository

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/saunok/everyday-tamil/backend/internal/db"
)

// Repository defines data access and health-check operations for Tamil vocabulary data.
type Repository interface {
	ListCategories(ctx context.Context) ([]db.Category, error)
	ListWords(ctx context.Context, arg db.ListWordsParams) ([]db.ListWordsRow, error)
	ListPhrases(ctx context.Context, arg db.ListPhrasesParams) ([]db.ListPhrasesRow, error)
	CreateSuggestion(ctx context.Context, arg db.CreateSuggestionParams) (db.Suggestion, error)
	Ping(ctx context.Context) error
}

var _ Repository = (*PostgresRepository)(nil)

// PostgresRepository implements Repository using pgxpool and sqlc queries.
type PostgresRepository struct {
	pool    *pgxpool.Pool
	queries *db.Queries
}

// NewPostgres returns a Repository backed by the given PostgreSQL connection pool.
func NewPostgres(pool *pgxpool.Pool) *PostgresRepository {
	return &PostgresRepository{
		pool:    pool,
		queries: db.New(pool),
	}
}

func (r *PostgresRepository) ListCategories(ctx context.Context) ([]db.Category, error) {
	return r.queries.ListCategories(ctx)
}

func (r *PostgresRepository) ListWords(ctx context.Context, arg db.ListWordsParams) ([]db.ListWordsRow, error) {
	return r.queries.ListWords(ctx, arg)
}

func (r *PostgresRepository) ListPhrases(ctx context.Context, arg db.ListPhrasesParams) ([]db.ListPhrasesRow, error) {
	return r.queries.ListPhrases(ctx, arg)
}

func (r *PostgresRepository) CreateSuggestion(ctx context.Context, arg db.CreateSuggestionParams) (db.Suggestion, error) {
	return r.queries.CreateSuggestion(ctx, arg)
}

func (r *PostgresRepository) Ping(ctx context.Context) error {
	return r.pool.Ping(ctx)
}
