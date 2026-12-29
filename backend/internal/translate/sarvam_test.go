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

func TestSarvamTranslateAnchoredEnToTaAndTaToEn(t *testing.T) {
	trSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("api-subscription-key") != "test-key" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		var req translateReq
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		if req.Model != sarvamTranslateMod || req.Mode != "formal" {
			t.Fatalf("unexpected translate params: %+v", req)
		}
		if req.SourceLanguageCode == "en-IN" {
			_ = json.NewEncoder(w).Encode(translateResp{TranslatedText: "மகள்"})
			return
		}
		_ = json.NewEncoder(w).Encode(translateResp{TranslatedText: "Please stop here"})
	}))
	defer trSrv.Close()

	chatSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req chatReq
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		if req.Model != sarvamModel {
			t.Fatalf("unexpected chat model: %+v", req)
		}
		userText := req.Messages[1].Content
		if strings.Contains(userText, "Accurate Tamil: மகள்") {
			_ = json.NewEncoder(w).Encode(map[string]any{
				"choices": []map[string]any{
					{"message": map[string]string{"content": `{"translated_text":"பொண்ணு","romanized":"Ponnu"}`}},
				},
			})
			return
		}
		if strings.Contains(userText, "Accurate English: Please stop here") {
			_ = json.NewEncoder(w).Encode(map[string]any{
				"choices": []map[string]any{
					{"message": map[string]string{"content": `{"translated_text":"Please stop here","romanized":"Inga nillunga"}`}},
				},
			})
			return
		}
		t.Fatalf("unexpected anchored user prompt: %q", userText)
	}))
	defer chatSrv.Close()

	client := NewSarvamClient("test-key")
	client.translateURL = trSrv.URL
	client.chatURL = chatSrv.URL

	res, err := client.Translate(context.Background(), "daughter", "en-to-ta")
	if err != nil {
		t.Fatalf("en-to-ta failed: %v", err)
	}
	if res.TranslatedText != "பொண்ணு" || res.Romanized != "Ponnu" {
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

func TestSarvamTranslateRejectsPlaceholdersAndFallsBackToAnchor(t *testing.T) {
	trSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(translateResp{TranslatedText: "எனக்கு கத்தரிக்காய் கிடைக்குமா?"})
	}))
	defer trSrv.Close()

	chatCalls := 0
	chatSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		chatCalls++
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{
				{"message": map[string]string{"content": `{"translated_text":"...","romanized":"..."}`}},
			},
		})
	}))
	defer chatSrv.Close()

	client := NewSarvamClient("test-key")
	client.translateURL = trSrv.URL
	client.chatURL = chatSrv.URL

	res, err := client.Translate(context.Background(), "Can I get brinjal", "en-to-ta")
	if err != nil {
		t.Fatalf("expected fallback to anchor, got err=%v", err)
	}
	if chatCalls != 2 || res.TranslatedText != "எனக்கு கத்தரிக்காய் கிடைக்குமா?" {
		t.Fatalf("unexpected fallback result: calls=%d res=%+v", chatCalls, res)
	}
}

func TestSarvamTranslateRetriesWhenEchoedOrTransliterated(t *testing.T) {
	trSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusInternalServerError)
	}))
	defer trSrv.Close()

	calls := 0
	chatSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		if calls == 1 {
			_ = json.NewEncoder(w).Encode(map[string]any{
				"choices": []map[string]any{
					{"message": map[string]string{"content": `{"translated_text":"இட்ஸ் சோ வார்ம்","romanized":"its so warm"}`}},
				},
			})
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{
				{"message": map[string]string{"content": `{"translated_text":"ரொம்ப வெக்கையா இருக்கு","romanized":"Romba vekkaiya irukku"}`}},
			},
		})
	}))
	defer chatSrv.Close()

	client := NewSarvamClient("test-key")
	client.translateURL = trSrv.URL
	client.chatURL = chatSrv.URL

	res, err := client.Translate(context.Background(), "its so warm", "en-to-ta")
	if err != nil {
		t.Fatalf("retry translate failed: %v", err)
	}
	if calls != 2 || res.Romanized != "Romba vekkaiya irukku" {
		t.Fatalf("expected 2 calls and valid translation, got calls=%d res=%+v", calls, res)
	}
}

func TestSarvamTranslateReturnsUnusableOutputWithoutAnchor(t *testing.T) {
	trSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusInternalServerError)
	}))
	defer trSrv.Close()

	calls := 0
	chatSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{
				{"message": map[string]string{"content": `{"translated_text":"can you give me Rs 100","romanized":"can you give me Rs 100"}`}},
			},
		})
	}))
	defer chatSrv.Close()

	client := NewSarvamClient("test-key")
	client.translateURL = trSrv.URL
	client.chatURL = chatSrv.URL

	_, err := client.Translate(context.Background(), "can you give me Rs 100", "en-to-ta")
	if !errors.Is(err, ErrUnusableOutput) || calls != 2 {
		t.Fatalf("expected ErrUnusableOutput after 2 attempts, got calls=%d err=%v", calls, err)
	}
}

func TestSarvamTranslateMissingKey(t *testing.T) {
	client := NewSarvamClient("")
	_, err := client.Translate(context.Background(), "hello", "en-to-ta")
	if !errors.Is(err, ErrUnavailable) {
		t.Fatalf("expected ErrUnavailable, got %v", err)
	}
}
