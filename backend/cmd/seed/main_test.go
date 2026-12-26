package main

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/alicebob/miniredis/v2"
	"github.com/redis/go-redis/v9"
	"github.com/saunok/everyday-tamil/backend/internal/cache"
	"github.com/saunok/everyday-tamil/backend/internal/db"
)

type fakeDB struct {
	categories map[string]int64
	words      map[int32]db.UpsertWordParams
	phrases    map[int32]db.UpsertPhraseParams
}

func newFakeDB() *fakeDB {
	return &fakeDB{
		categories: map[string]int64{},
		words:      map[int32]db.UpsertWordParams{},
		phrases:    map[int32]db.UpsertPhraseParams{},
	}
}

func (f *fakeDB) UpsertCategory(_ context.Context, arg db.UpsertCategoryParams) (db.Category, error) {
	if id, ok := f.categories[arg.Slug]; ok {
		return db.Category{ID: id, Slug: arg.Slug, Name: arg.Name}, nil
	}
	id := int64(len(f.categories) + 1)
	f.categories[arg.Slug] = id
	return db.Category{ID: id, Slug: arg.Slug, Name: arg.Name}, nil
}

func (f *fakeDB) UpsertWord(_ context.Context, arg db.UpsertWordParams) (int64, error) {
	f.words[arg.Position] = arg
	return int64(arg.Position), nil
}

func (f *fakeDB) UpsertPhrase(_ context.Context, arg db.UpsertPhraseParams) (int64, error) {
	f.phrases[arg.Position] = arg
	return int64(arg.Position), nil
}

type fakeSynth struct {
	calls []string
}

func (s *fakeSynth) Model() string   { return "bulbul:v4-flash" }
func (s *fakeSynth) Speaker() string { return "ishita" }
func (s *fakeSynth) Synthesize(_ context.Context, tamilText string) ([]byte, error) {
	s.calls = append(s.calls, tamilText)
	return []byte("ID3-MOCK-" + tamilText), nil
}

func TestRunSeedAndAudioHashSkip(t *testing.T) {
	tmp := t.TempDir()
	seedDir := filepath.Join(tmp, "seed")
	audioDir := filepath.Join(tmp, "audio")
	if err := os.MkdirAll(seedDir, 0o755); err != nil {
		t.Fatal(err)
	}

	words, _ := json.Marshal([]WordSeed{{
		Position: 1, Category: "greetings", English: "Hello",
		Tamil: "வணக்கம்", Romanized: "vanakkam", Pronunciation: "va-NAK-kam",
		ExampleTamil: "வணக்கம், நல்லா இருக்கீங்களா?", ExampleRomanized: "vanakkam, nallaa irukkeengalaa?",
		ExampleEnglish: "Hello, are you doing well?", Verified: false,
	}})
	phrases, _ := json.Marshal([]PhraseSeed{{
		Position: 1, Category: "greetings", English: "Did you eat?",
		Tamil: "சாப்டீங்களா?", Pronunciation: "saap-TEEN-ga-laa?", Verified: false,
	}})
	_ = os.WriteFile(filepath.Join(seedDir, "words.json"), words, 0o644)
	_ = os.WriteFile(filepath.Join(seedDir, "phrases.json"), phrases, 0o644)

	mr := miniredis.RunT(t)
	rdb := redis.NewClient(&redis.Options{Addr: mr.Addr()})
	store := cache.NewFromClient(rdb, time.Minute, nil)
	store.Set(context.Background(), cache.ListKey("words", "", ""), []byte(`[]`))

	fdb := newFakeDB()
	synth := &fakeSynth{}

	stats, err := RunSeed(context.Background(), fdb, store, synth, seedDir, audioDir, false)
	if err != nil {
		t.Fatalf("first seed failed: %v", err)
	}
	if stats.Words != 1 || stats.Phrases != 1 || stats.AudioGenerated != 3 || stats.AudioSkipped != 0 {
		t.Fatalf("unexpected first seed stats: %+v", stats)
	}
	if len(synth.calls) != 3 {
		t.Fatalf("expected 3 TTS calls, got %d", len(synth.calls))
	}
	// Must send Tamil script, never romanized text.
	for _, sent := range synth.calls {
		if sent == "vanakkam" || sent == "saap-TEEN-ga-laa?" {
			t.Fatalf("romanized text sent to TTS: %q", sent)
		}
	}
	// Cache should be flushed.
	if _, ok := store.Get(context.Background(), cache.ListKey("words", "", "")); ok {
		t.Fatal("expected list cache to be flushed after seeding")
	}

	// Second run with unchanged text should skip all 3 audio files.
	stats2, err := RunSeed(context.Background(), fdb, store, synth, seedDir, audioDir, false)
	if err != nil {
		t.Fatalf("second seed failed: %v", err)
	}
	if stats2.AudioGenerated != 0 || stats2.AudioSkipped != 3 {
		t.Fatalf("expected 3 skipped on second run, got %+v", stats2)
	}
}
