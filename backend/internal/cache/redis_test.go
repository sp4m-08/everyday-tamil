package cache

import (
	"context"
	"io"
	"log/slog"
	"testing"
	"time"

	"github.com/alicebob/miniredis/v2"
	"github.com/redis/go-redis/v9"
)

func discardLogger() *slog.Logger {
	return slog.New(slog.NewTextHandler(io.Discard, nil))
}

func newMiniStore(t *testing.T) (*miniredis.Miniredis, *Store) {
	t.Helper()
	mr := miniredis.RunT(t)
	client := redis.NewClient(&redis.Options{Addr: mr.Addr()})
	t.Cleanup(func() { _ = client.Close() })
	return mr, NewFromClient(client, 5*time.Minute, discardLogger())
}

func TestGetSetAndListKey(t *testing.T) {
	_, store := newMiniStore(t)
	ctx := context.Background()

	if err := store.Ping(ctx); err != nil {
		t.Fatalf("expected ping to succeed, got %v", err)
	}

	key := ListKey("words", "daily-life", "Vanakkam World")
	if want := "et:words:daily-life:vanakkam+world"; key != want {
		t.Fatalf("ListKey = %q, want %q", key, want)
	}

	if got, ok := store.Get(ctx, key); ok || got != nil {
		t.Fatalf("expected cache miss, got (%q, %v)", got, ok)
	}

	payload := []byte(`[{"id":1}]`)
	store.Set(ctx, key, payload)

	got, ok := store.Get(ctx, key)
	if !ok {
		t.Fatal("expected cache hit after Set")
	}
	if string(got) != string(payload) {
		t.Fatalf("got %q, want %q", got, payload)
	}
}

func TestFlushLists(t *testing.T) {
	mr, store := newMiniStore(t)
	ctx := context.Background()

	store.Set(ctx, ListKey("categories", "", ""), []byte(`[]`))
	store.Set(ctx, ListKey("words", "food", ""), []byte(`[]`))
	if err := mr.Set("rl:127.0.0.1:202612260000", "3"); err != nil {
		t.Fatalf("seed rate limit key: %v", err)
	}

	if err := store.FlushLists(ctx); err != nil {
		t.Fatalf("FlushLists failed: %v", err)
	}

	if _, ok := store.Get(ctx, ListKey("categories", "", "")); ok {
		t.Fatal("expected categories list key to be flushed")
	}
	if _, ok := store.Get(ctx, ListKey("words", "food", "")); ok {
		t.Fatal("expected words list key to be flushed")
	}
	if !mr.Exists("rl:127.0.0.1:202612260000") {
		t.Fatal("expected non-list rate limit key to be preserved")
	}
}

func TestRedisDownFallback(t *testing.T) {
	ctx := context.Background()

	t.Run("nil client", func(t *testing.T) {
		store := NewFromClient(nil, time.Minute, discardLogger())

		if err := store.Ping(ctx); err == nil {
			t.Fatal("expected Ping error for nil client")
		}
		if got, ok := store.Get(ctx, "et:words::"); ok || got != nil {
			t.Fatalf("expected (nil, false), got (%v, %v)", got, ok)
		}
		store.Set(ctx, "et:words::", []byte(`[]`))
		if err := store.FlushLists(ctx); err != nil {
			t.Fatalf("expected nil FlushLists for nil client, got %v", err)
		}
		allowed, rem := store.Allow(ctx, "127.0.0.1", 10)
		if !allowed || rem != 10 {
			t.Fatalf("Allow = (%v, %d), want (true, 10)", allowed, rem)
		}
		if err := store.Close(); err != nil {
			t.Fatalf("expected nil Close error, got %v", err)
		}
	})

	t.Run("stopped miniredis", func(t *testing.T) {
		mr, store := newMiniStore(t)
		mr.Close()

		if err := store.Ping(ctx); err == nil {
			t.Fatal("expected Ping error when Redis is stopped")
		}
		if got, ok := store.Get(ctx, "et:words::"); ok || got != nil {
			t.Fatalf("expected (nil, false) on stopped Redis, got (%v, %v)", got, ok)
		}
		store.Set(ctx, "et:words::", []byte(`[]`))
		if err := store.FlushLists(ctx); err == nil {
			t.Fatal("expected FlushLists error when Redis is stopped")
		}
		allowed, rem := store.Allow(ctx, "127.0.0.1", 10)
		if !allowed || rem != 10 {
			t.Fatalf("Allow fail-open = (%v, %d), want (true, 10)", allowed, rem)
		}
	})
}

func TestAllowRateLimit(t *testing.T) {
	_, store := newMiniStore(t)
	ctx := context.Background()

	for i := range 3 {
		allowed, rem := store.Allow(ctx, "192.0.2.1", 3)
		wantRem := int64(2 - i)
		if !allowed || rem != wantRem {
			t.Fatalf("req %d: Allow = (%v, %d), want (true, %d)", i+1, allowed, rem, wantRem)
		}
	}

	allowed, rem := store.Allow(ctx, "192.0.2.1", 3)
	if allowed || rem != 0 {
		t.Fatalf("req 4: Allow = (%v, %d), want (false, 0)", allowed, rem)
	}

	// Independent IP still allowed.
	allowed, rem = store.Allow(ctx, "192.0.2.2", 3)
	if !allowed || rem != 2 {
		t.Fatalf("other IP: Allow = (%v, %d), want (true, 2)", allowed, rem)
	}
}
