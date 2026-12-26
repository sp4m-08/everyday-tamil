package cache

import (
	"context"
	"fmt"
	"log/slog"
	"net/url"
	"strings"
	"time"

	"github.com/redis/go-redis/v9"
)

const ListCachePrefix = "et:"

type Store struct {
	client *redis.Client
	ttl    time.Duration
	log    *slog.Logger
}

func New(redisURL string, ttl time.Duration, log *slog.Logger) *Store {
	if log == nil {
		log = slog.Default()
	}
	if strings.TrimSpace(redisURL) == "" {
		return &Store{ttl: ttl, log: log}
	}
	opts, err := redis.ParseURL(redisURL)
	if err != nil {
		log.Warn("invalid REDIS_URL; running without Redis", "err", err)
		return &Store{ttl: ttl, log: log}
	}
	opts.DialTimeout = 2 * time.Second
	opts.ReadTimeout = 2 * time.Second
	opts.WriteTimeout = 2 * time.Second
	return &Store{
		client: redis.NewClient(opts),
		ttl:    ttl,
		log:    log,
	}
}

// NewFromClient wraps an existing redis.Client (useful for tests).
func NewFromClient(client *redis.Client, ttl time.Duration, log *slog.Logger) *Store {
	if log == nil {
		log = slog.Default()
	}
	return &Store{client: client, ttl: ttl, log: log}
}

func (s *Store) Close() error {
	if s.client == nil {
		return nil
	}
	return s.client.Close()
}

func (s *Store) Ping(ctx context.Context) error {
	if s.client == nil {
		return fmt.Errorf("redis disabled")
	}
	return s.client.Ping(ctx).Err()
}

func ListKey(kind, category, q string) string {
	return fmt.Sprintf("%s%s:%s:%s", ListCachePrefix, kind, url.QueryEscape(category), url.QueryEscape(strings.ToLower(q)))
}

func (s *Store) Get(ctx context.Context, key string) ([]byte, bool) {
	if s.client == nil {
		return nil, false
	}
	val, err := s.client.Get(ctx, key).Bytes()
	if err == redis.Nil {
		return nil, false
	}
	if err != nil {
		s.log.Warn("redis get failed, falling back to postgres", "key", key, "err", err)
		return nil, false
	}
	return val, true
}

func (s *Store) Set(ctx context.Context, key string, val []byte) {
	s.SetWithTTL(ctx, key, val, s.ttl)
}

func (s *Store) SetWithTTL(ctx context.Context, key string, val []byte, ttl time.Duration) {
	if s.client == nil {
		return
	}
	if err := s.client.Set(ctx, key, val, ttl).Err(); err != nil {
		s.log.Warn("redis set failed", "key", key, "err", err)
	}
}

// FlushLists clears all cached list responses after seeding.
func (s *Store) FlushLists(ctx context.Context) error {
	if s.client == nil {
		return nil
	}
	var cursor uint64
	for {
		keys, next, err := s.client.Scan(ctx, cursor, ListCachePrefix+"*", 100).Result()
		if err != nil {
			s.log.Warn("redis scan failed during flush", "err", err)
			return err
		}
		if len(keys) > 0 {
			if err := s.client.Del(ctx, keys...).Err(); err != nil {
				s.log.Warn("redis del failed during flush", "err", err)
				return err
			}
		}
		cursor = next
		if cursor == 0 {
			break
		}
	}
	return nil
}

// Allow enforces a per-IP fixed-window rate limit per minute. Fails open if Redis is down.
func (s *Store) Allow(ctx context.Context, ip string, limitPerMinute int) (bool, int64) {
	if s.client == nil || limitPerMinute <= 0 {
		return true, int64(limitPerMinute)
	}
	bucket := time.Now().UTC().Format("200601021504")
	key := fmt.Sprintf("rl:%s:%s", ip, bucket)

	pipe := s.client.TxPipeline()
	countCmd := pipe.Incr(ctx, key)
	pipe.Expire(ctx, key, 65*time.Second)
	if _, err := pipe.Exec(ctx); err != nil {
		s.log.Warn("redis rate limit failed, allowing request", "ip", ip, "err", err)
		return true, int64(limitPerMinute)
	}
	count := countCmd.Val()
	remaining := int64(limitPerMinute) - count
	if remaining < 0 {
		remaining = 0
	}
	return count <= int64(limitPerMinute), remaining
}
