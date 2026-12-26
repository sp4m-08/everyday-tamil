package translate

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestSarvamTranslateEnToTaAndTaToEn(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("api-subscription-key") != "test-key" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		var req chatReq
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		if req.Model != sarvamModel || req.ReasoningEffort != "low" {
			t.Fatalf("unexpected chat params: %+v", req)
		}
		userText := req.Messages[1].Content
		if strings.Contains(req.Messages[0].Content, "Translate English") {
			if userText != "please stop over here" {
				t.Fatalf("unexpected input: %q", userText)
			}
			_ = json.NewEncoder(w).Encode(map[string]any{
				"choices": []map[string]any{
					{"message": map[string]string{"content": `{"translated_text":"இங்க நில்லுங்க","romanized":"Inga nillunga"}`}},
				},
			})
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{
				{"message": map[string]string{"content": `{"translated_text":"Please stop here","romanized":"Inga nillunga"}`}},
			},
		})
	}))
	defer srv.Close()

	client := NewSarvamClient("test-key")
	client.chatURL = srv.URL

	res, err := client.Translate(context.Background(), "please stop over here", "en-to-ta")
	if err != nil {
		t.Fatalf("en-to-ta failed: %v", err)
	}
	if res.TranslatedText != "இங்க நில்லுங்க" || res.Romanized != "Inga nillunga" {
		t.Fatalf("unexpected en-to-ta result: %+v", res)
	}

	res2, err := client.Translate(context.Background(), "இங்க நில்லுங்க", "ta-to-en")
	if err != nil {
		t.Fatalf("ta-to-en failed: %v", err)
	}
	if res2.TranslatedText != "Please stop here" || res2.Romanized != "Inga nillunga" {
		t.Fatalf("unexpected ta-to-en result: %+v", res2)
	}
}

func TestSarvamTranslateMissingKey(t *testing.T) {
	client := NewSarvamClient("")
	_, err := client.Translate(context.Background(), "hello", "en-to-ta")
	if !errors.Is(err, ErrUnavailable) {
		t.Fatalf("expected ErrUnavailable, got %v", err)
	}
}
