package handler

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/alicebob/miniredis/v2"
	"github.com/gin-gonic/gin"
	"github.com/redis/go-redis/v9"
	"github.com/saunok/everyday-tamil/backend/internal/cache"
	"github.com/saunok/everyday-tamil/backend/internal/config"
	"github.com/saunok/everyday-tamil/backend/internal/db"
	"github.com/saunok/everyday-tamil/backend/internal/service"
	"github.com/saunok/everyday-tamil/backend/internal/translate"
)

type spyRepo struct {
	categories []db.Category
	words      []db.ListWordsRow
	phrases    []db.ListPhrasesRow
	pingErr    error
	listErr    error

	categoriesCalls int
	wordsCalls      int
	phrasesCalls    int
	pingCalls       int
	lastWordsParams db.ListWordsParams
	lastPhraseParam db.ListPhrasesParams
	createdSuggests []db.CreateSuggestionParams
}

func (s *spyRepo) ListCategories(context.Context) ([]db.Category, error) {
	s.categoriesCalls++
	if s.listErr != nil {
		return nil, s.listErr
	}
	return s.categories, nil
}

func (s *spyRepo) ListWords(_ context.Context, arg db.ListWordsParams) ([]db.ListWordsRow, error) {
	s.wordsCalls++
	s.lastWordsParams = arg
	if s.listErr != nil {
		return nil, s.listErr
	}
	return s.words, nil
}

func (s *spyRepo) ListPhrases(_ context.Context, arg db.ListPhrasesParams) ([]db.ListPhrasesRow, error) {
	s.phrasesCalls++
	s.lastPhraseParam = arg
	if s.listErr != nil {
		return nil, s.listErr
	}
	return s.phrases, nil
}

func (s *spyRepo) CreateSuggestion(_ context.Context, arg db.CreateSuggestionParams) (db.Suggestion, error) {
	s.createdSuggests = append(s.createdSuggests, arg)
	return db.Suggestion{
		ID:      int64(len(s.createdSuggests)),
		Kind:    arg.Kind,
		English: arg.English,
		Tamil:   arg.Tamil,
		Note:    arg.Note,
	}, nil
}

func (s *spyRepo) Ping(context.Context) error {
	s.pingCalls++
	return s.pingErr
}

func sampleRepo() *spyRepo {
	return &spyRepo{
		categories: []db.Category{
			{ID: 1, Slug: "greetings", Name: "Greetings"},
		},
		words: []db.ListWordsRow{
			{
				ID:            1,
				CategoryID:    1,
				CategorySlug:  "greetings",
				CategoryName:  "Greetings",
				Position:      1,
				English:       "Hello",
				Tamil:         "வணக்கம்",
				Romanized:     "Vanakkam",
				Pronunciation: "va-nak-kam",
				WordAudioUrl:  "/audio/word-1.mp3",
			},
		},
		phrases: []db.ListPhrasesRow{
			{
				ID:            1,
				CategoryID:    1,
				CategorySlug:  "greetings",
				CategoryName:  "Greetings",
				Position:      1,
				English:       "How are you?",
				Tamil:         "எப்படி இருக்கீங்க?",
				Pronunciation: "ep-pa-di i-ruk-keen-ga",
				AudioUrl:      "/audio/phrase-1.mp3",
			},
		},
	}
}

func newTestRouter(t *testing.T, repo *spyRepo, withRedis bool, cfg config.Config) (*gin.Engine, *miniredis.Miniredis) {
	t.Helper()
	gin.SetMode(gin.TestMode)

	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	var (
		mr    *miniredis.Miniredis
		store *cache.Store
	)
	if withRedis {
		mr = miniredis.RunT(t)
		client := redis.NewClient(&redis.Options{Addr: mr.Addr()})
		t.Cleanup(func() { _ = client.Close() })
		store = cache.NewFromClient(client, 10*time.Minute, log)
	}
	if cfg.RateLimitRPM == 0 {
		cfg.RateLimitRPM = 120
	}
	if len(cfg.CORSOrigins) == 0 {
		cfg.CORSOrigins = []string{"http://localhost:5173"}
	}
	if cfg.AudioDir == "" {
		cfg.AudioDir = t.TempDir()
	}

	svc := service.New(repo, store)
	return NewRouter(svc, store, cfg, log), mr
}

func doReq(r http.Handler, method, target string, headers map[string]string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, target, nil)
	req.RemoteAddr = "203.0.113.10:12345"
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, req)
	return rec
}

func TestHealthz(t *testing.T) {
	t.Run("db ok and redis ok", func(t *testing.T) {
		r, _ := newTestRouter(t, sampleRepo(), true, config.Config{})
		rec := doReq(r, http.MethodGet, "/healthz", nil)
		if rec.Code != http.StatusOK {
			t.Fatalf("status = %d, want 200", rec.Code)
		}
		var body map[string]string
		if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
			t.Fatalf("unmarshal: %v", err)
		}
		if body["status"] != "ok" || body["db"] != "ok" || body["redis"] != "ok" {
			t.Fatalf("unexpected body: %v", body)
		}
	})

	t.Run("db down returns 503", func(t *testing.T) {
		repo := sampleRepo()
		repo.pingErr = errors.New("connection refused")
		r, _ := newTestRouter(t, repo, true, config.Config{})

		rec := doReq(r, http.MethodGet, "/healthz", nil)
		if rec.Code != http.StatusServiceUnavailable {
			t.Fatalf("status = %d, want 503", rec.Code)
		}
		var body map[string]string
		if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
			t.Fatalf("unmarshal: %v", err)
		}
		if body["status"] != "degraded" || body["db"] != "down" || body["redis"] != "ok" {
			t.Fatalf("unexpected body: %v", body)
		}
	})

	t.Run("redis down still returns 200", func(t *testing.T) {
		r, mr := newTestRouter(t, sampleRepo(), true, config.Config{})
		mr.Close()

		rec := doReq(r, http.MethodGet, "/healthz", nil)
		if rec.Code != http.StatusOK {
			t.Fatalf("status = %d, want 200", rec.Code)
		}
		var body map[string]string
		if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
			t.Fatalf("unmarshal: %v", err)
		}
		if body["status"] != "ok" || body["db"] != "ok" || body["redis"] != "down" {
			t.Fatalf("unexpected body: %v", body)
		}
	})
}

func TestListEndpointsAndCacheAside(t *testing.T) {
	repo := sampleRepo()
	r, _ := newTestRouter(t, repo, true, config.Config{})

	// Categories: miss then hit
	rec1 := doReq(r, http.MethodGet, "/api/v1/categories", nil)
	if rec1.Code != http.StatusOK {
		t.Fatalf("categories status = %d, want 200", rec1.Code)
	}
	rec2 := doReq(r, http.MethodGet, "/api/v1/categories", nil)
	if rec2.Code != http.StatusOK {
		t.Fatalf("categories cached status = %d, want 200", rec2.Code)
	}
	if repo.categoriesCalls != 1 {
		t.Fatalf("categoriesCalls = %d, want 1 (cache hit on 2nd req)", repo.categoriesCalls)
	}
	if rec1.Body.String() != rec2.Body.String() {
		t.Fatalf("cached body mismatch: %s vs %s", rec1.Body.String(), rec2.Body.String())
	}

	// Words: miss then hit (including case-insensitive q normalization)
	rec1 = doReq(r, http.MethodGet, "/api/v1/words?category=greetings&q=Vanakkam", nil)
	if rec1.Code != http.StatusOK {
		t.Fatalf("words status = %d, want 200", rec1.Code)
	}
	if repo.lastWordsParams.Category != "greetings" || repo.lastWordsParams.Q != "Vanakkam" {
		t.Fatalf("unexpected words params: %+v", repo.lastWordsParams)
	}
	rec2 = doReq(r, http.MethodGet, "/api/v1/words?category=greetings&q=vanakkam", nil)
	if rec2.Code != http.StatusOK {
		t.Fatalf("words cached status = %d, want 200", rec2.Code)
	}
	if repo.wordsCalls != 1 {
		t.Fatalf("wordsCalls = %d, want 1 (cache hit on 2nd req)", repo.wordsCalls)
	}

	// Phrases: miss then hit
	rec1 = doReq(r, http.MethodGet, "/api/v1/phrases?category=greetings&q=how", nil)
	if rec1.Code != http.StatusOK {
		t.Fatalf("phrases status = %d, want 200", rec1.Code)
	}
	if repo.lastPhraseParam.Category != "greetings" || repo.lastPhraseParam.Q != "how" {
		t.Fatalf("unexpected phrases params: %+v", repo.lastPhraseParam)
	}
	rec2 = doReq(r, http.MethodGet, "/api/v1/phrases?category=greetings&q=how", nil)
	if rec2.Code != http.StatusOK || repo.phrasesCalls != 1 {
		t.Fatalf("phrasesCalls = %d, status = %d; want 1, 200", repo.phrasesCalls, rec2.Code)
	}
}

func TestValidationErrors(t *testing.T) {
	repo := sampleRepo()
	r, _ := newTestRouter(t, repo, true, config.Config{})

	badTargets := []string{
		"/api/v1/words?category=Greetings",
		"/api/v1/words?category=bad_slug!",
		"/api/v1/words?category=" + strings.Repeat("a", 65),
		"/api/v1/words?q=" + strings.Repeat("a", 101),
		"/api/v1/phrases?category=INVALID",
		"/api/v1/phrases?q=" + strings.Repeat("z", 101),
	}
	for _, target := range badTargets {
		rec := doReq(r, http.MethodGet, target, nil)
		if rec.Code != http.StatusBadRequest {
			t.Fatalf("%s: status = %d, want 400 (body=%s)", target, rec.Code, rec.Body.String())
		}
	}
	if repo.wordsCalls != 0 || repo.phrasesCalls != 0 {
		t.Fatalf("expected repo not to be called on invalid input; got words=%d phrases=%d", repo.wordsCalls, repo.phrasesCalls)
	}

	// Boundary valid lengths succeed.
	okCategory := strings.Repeat("a", 64)
	okQuery := strings.Repeat("b", 100)
	if rec := doReq(r, http.MethodGet, "/api/v1/words?category="+okCategory+"&q="+okQuery, nil); rec.Code != http.StatusOK {
		t.Fatalf("boundary valid request failed with status %d", rec.Code)
	}
}

func TestRedisDownFallback(t *testing.T) {
	repo := sampleRepo()
	r, mr := newTestRouter(t, repo, true, config.Config{})
	mr.Close()

	for _, path := range []string{"/api/v1/categories", "/api/v1/words", "/api/v1/phrases"} {
		rec := doReq(r, http.MethodGet, path, nil)
		if rec.Code != http.StatusOK {
			t.Fatalf("%s with Redis down: status = %d, want 200", path, rec.Code)
		}
	}
	if repo.categoriesCalls != 1 || repo.wordsCalls != 1 || repo.phrasesCalls != 1 {
		t.Fatalf("expected fallback to repo on all endpoints")
	}
}

func TestRateLimiting(t *testing.T) {
	repo := sampleRepo()
	r, _ := newTestRouter(t, repo, true, config.Config{RateLimitRPM: 2})

	rec1 := doReq(r, http.MethodGet, "/api/v1/categories", nil)
	rec2 := doReq(r, http.MethodGet, "/api/v1/words", nil)
	rec3 := doReq(r, http.MethodGet, "/api/v1/phrases", nil)

	if rec1.Code != http.StatusOK || rec2.Code != http.StatusOK {
		t.Fatalf("first two requests should succeed, got %d and %d", rec1.Code, rec2.Code)
	}
	if rec3.Code != http.StatusTooManyRequests {
		t.Fatalf("third request status = %d, want 429", rec3.Code)
	}
	if !strings.Contains(rec3.Body.String(), "rate limit exceeded") {
		t.Fatalf("expected rate limit JSON body, got %s", rec3.Body.String())
	}

	// Health endpoint is not rate-limited.
	if rec := doReq(r, http.MethodGet, "/healthz", nil); rec.Code != http.StatusOK {
		t.Fatalf("/healthz status = %d, want 200", rec.Code)
	}
}

func TestCORS(t *testing.T) {
	r, _ := newTestRouter(t, sampleRepo(), false, config.Config{
		CORSOrigins: []string{"http://localhost:5173"},
	})

	allowed := doReq(r, http.MethodGet, "/api/v1/categories", map[string]string{
		"Origin": "http://localhost:5173",
	})
	if got := allowed.Header().Get("Access-Control-Allow-Origin"); got != "http://localhost:5173" {
		t.Fatalf("Allow-Origin = %q, want http://localhost:5173", got)
	}
	if got := allowed.Header().Get("Vary"); got != "Origin" {
		t.Fatalf("Vary = %q, want Origin", got)
	}

	disallowed := doReq(r, http.MethodGet, "/api/v1/categories", map[string]string{
		"Origin": "https://evil.example",
	})
	if got := disallowed.Header().Get("Access-Control-Allow-Origin"); got != "" {
		t.Fatalf("expected empty Allow-Origin for disallowed origin, got %q", got)
	}

	preflight := doReq(r, http.MethodOptions, "/api/v1/words", map[string]string{
		"Origin": "http://localhost:5173",
	})
	if preflight.Code != http.StatusNoContent {
		t.Fatalf("OPTIONS status = %d, want 204", preflight.Code)
	}
	if got := preflight.Header().Get("Access-Control-Allow-Methods"); !strings.Contains(got, "GET") {
		t.Fatalf("Allow-Methods = %q, expected GET", got)
	}
}

func TestStaticAudioCacheHeaders(t *testing.T) {
	audioDir := t.TempDir()
	audioBytes := []byte("ID3-dummy-mp3")
	if err := os.WriteFile(filepath.Join(audioDir, "word-1.mp3"), audioBytes, 0o600); err != nil {
		t.Fatalf("write dummy mp3: %v", err)
	}

	r, _ := newTestRouter(t, sampleRepo(), false, config.Config{AudioDir: audioDir})

	rec := doReq(r, http.MethodGet, "/audio/word-1.mp3", nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /audio/word-1.mp3 status = %d, want 200", rec.Code)
	}
	if rec.Body.String() != string(audioBytes) {
		t.Fatalf("audio body = %q, want %q", rec.Body.String(), audioBytes)
	}
	wantCC := "public, max-age=31536000, immutable"
	if got := rec.Header().Get("Cache-Control"); got != wantCC {
		t.Fatalf("Cache-Control = %q, want %q", got, wantCC)
	}
}

func TestCreateSuggestion(t *testing.T) {
	repo := sampleRepo()
	r, _ := newTestRouter(t, repo, true, config.Config{})

	post := func(body string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodPost, "/api/v1/suggestions", strings.NewReader(body))
		req.RemoteAddr = "203.0.113.10:12345"
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, req)
		return rec
	}

	okRec := post(`{"kind":"phrase","english":" Where is the metro? ","tamil":"metro enga irukku?","note":"Useful near Central"}`)
	if okRec.Code != http.StatusCreated {
		t.Fatalf("POST /api/v1/suggestions status = %d, want 201; body=%s", okRec.Code, okRec.Body.String())
	}
	if len(repo.createdSuggests) != 1 || repo.createdSuggests[0].English != "Where is the metro?" {
		t.Fatalf("unexpected saved suggestion: %+v", repo.createdSuggests)
	}

	for _, badBody := range []string{
		`{"kind":"sentence","english":"Hello"}`,
		`{"kind":"word","english":"a"}`,
		`{"kind":"word","english":""}`,
		`not-json`,
	} {
		badRec := post(badBody)
		if badRec.Code != http.StatusBadRequest {
			t.Fatalf("body %s -> status %d, want 400", badBody, badRec.Code)
		}
	}
}

type spyTranslator struct {
	calls int
}

func (s *spyTranslator) Translate(_ context.Context, text, direction string) (translate.Result, error) {
	s.calls++
	return translate.Result{
		TranslatedText: "தண்ணி குடுங்க",
		Romanized:      "thanni kudunga",
		Direction:      direction,
	}, nil
}

func TestTranslateEndpoint(t *testing.T) {
	repo := sampleRepo()
	mr := miniredis.RunT(t)
	store := cache.NewFromClient(redis.NewClient(&redis.Options{Addr: mr.Addr()}), time.Minute, slog.New(slog.NewTextHandler(io.Discard, nil)))
	defer store.Close()

	// Unconfigured translator -> 503
	unconfiguredRouter := NewRouter(service.New(repo, store), store, config.Config{RateLimitRPM: 120}, slog.New(slog.NewTextHandler(io.Discard, nil)))
	req503 := httptest.NewRequest(http.MethodPost, "/api/v1/translate", strings.NewReader(`{"text":"Give me water","direction":"en-to-ta"}`))
	req503.RemoteAddr = "203.0.113.10:12345"
	rec503 := httptest.NewRecorder()
	unconfiguredRouter.ServeHTTP(rec503, req503)
	if rec503.Code != http.StatusServiceUnavailable {
		t.Fatalf("unconfigured translate status = %d, want 503", rec503.Code)
	}

	// Configured translator caches identical calls in Redis
	tr := &spyTranslator{}
	r := NewRouter(service.New(repo, store).WithTranslator(tr), store, config.Config{RateLimitRPM: 120}, slog.New(slog.NewTextHandler(io.Discard, nil)))
	post := func(body string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodPost, "/api/v1/translate", strings.NewReader(body))
		req.RemoteAddr = "203.0.113.10:12345"
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, req)
		return rec
	}

	if rec := post(`{"text":"Give me water","direction":"invalid"}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("invalid direction status = %d, want 400", rec.Code)
	}
	first := post(`{"text":"Give me water","direction":"en-to-ta"}`)
	if first.Code != http.StatusOK || tr.calls != 1 {
		t.Fatalf("first translate status=%d calls=%d body=%s", first.Code, tr.calls, first.Body.String())
	}
	second := post(`{"text":"  give me water  ","direction":"en-to-ta"}`)
	if second.Code != http.StatusOK || tr.calls != 1 {
		t.Fatalf("expected cached hit without extra translator call; status=%d calls=%d", second.Code, tr.calls)
	}
}

type spySynthesizer struct {
	calls int
}

func (s *spySynthesizer) Synthesize(_ context.Context, _ string) ([]byte, error) {
	s.calls++
	return []byte("ID3fake-mp3-bytes"), nil
}
func (s *spySynthesizer) Model() string   { return "bulbul:v4-flash" }
func (s *spySynthesizer) Speaker() string { return "thenmozhi_ta_customer" }

func TestTTSEndpoint(t *testing.T) {
	repo := sampleRepo()
	mr := miniredis.RunT(t)
	store := cache.NewFromClient(redis.NewClient(&redis.Options{Addr: mr.Addr()}), time.Minute, slog.New(slog.NewTextHandler(io.Discard, nil)))
	defer store.Close()

	// Unconfigured TTS -> 503
	r503 := NewRouter(service.New(repo, store), store, config.Config{RateLimitRPM: 120}, slog.New(slog.NewTextHandler(io.Discard, nil)))
	req503 := httptest.NewRequest(http.MethodPost, "/api/v1/tts", strings.NewReader(`{"text":"வணக்கம்"}`))
	req503.RemoteAddr = "203.0.113.10:12345"
	rec503 := httptest.NewRecorder()
	r503.ServeHTTP(rec503, req503)
	if rec503.Code != http.StatusServiceUnavailable {
		t.Fatalf("unconfigured tts status = %d, want 503", rec503.Code)
	}

	sy := &spySynthesizer{}
	r := NewRouter(service.New(repo, store).WithSynthesizer(sy), store, config.Config{RateLimitRPM: 120}, slog.New(slog.NewTextHandler(io.Discard, nil)))
	post := func(body string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodPost, "/api/v1/tts", strings.NewReader(body))
		req.RemoteAddr = "203.0.113.10:12345"
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, req)
		return rec
	}

	if rec := post(`{"text":"hello"}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("non-tamil tts status = %d, want 400", rec.Code)
	}
	first := post(`{"text":"3 கிலோ பீன்ஸ் கிடைக்குமா?"}`)
	if first.Code != http.StatusOK || sy.calls != 1 || first.Header().Get("Content-Type") != "audio/mpeg" {
		t.Fatalf("first tts failed: status=%d calls=%d ct=%q", first.Code, sy.calls, first.Header().Get("Content-Type"))
	}
	second := post(`{"text":"3 கிலோ பீன்ஸ் கிடைக்குமா?"}`)
	if second.Code != http.StatusOK || sy.calls != 1 || second.Body.String() != first.Body.String() {
		t.Fatalf("expected cached tts hit: status=%d calls=%d", second.Code, sy.calls)
	}
}
