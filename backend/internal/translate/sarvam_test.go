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

func TestSarvamTranslateDualAnchorPicksCorrectGenderAndFallsBackCleanly(t *testing.T) {
	trSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req translateReq
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		if req.Model == sarvamTranslateMod {
			// Mimics sarvam-translate:v1's real bug: brother -> sister.
			_ = json.NewEncoder(w).Encode(translateResp{TranslatedText: "நான் அவருடைய சகோதரியிடம் பேச வேண்டும்."})
			return
		}
		_ = json.NewEncoder(w).Encode(translateResp{TranslatedText: "நான் அவருடைய சகோதரரிடம் பேச வேண்டும்."})
	}))
	defer trSrv.Close()

	chatCalls := 0
	chatSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		chatCalls++
		var req chatReq
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		userText := req.Messages[1].Content
		if !strings.Contains(userText, "Draft A:") || !strings.Contains(userText, "Draft B:") {
			t.Fatalf("expected both Draft A and Draft B, got %q", userText)
		}
		if chatCalls == 1 {
			// First attempt returns gender-inverted slash output; guard must reject it.
			_ = json.NewEncoder(w).Encode(map[string]any{
				"choices": []map[string]any{
					{"message": map[string]string{"content": `{"translated_text":"நான் அவனோட தம்பி/தங்கச்சி கூட பேசணும்.","romanized":"Naan avanoda thambi/thangachi kooda pesanum."}`}},
				},
			})
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{
				{"message": map[string]string{"content": `{"translated_text":"நான் அவரோட தம்பி கிட்ட பேசணும்.","romanized":"Naan avaroda thambi kitta pesanum."}`}},
			},
		})
	}))
	defer chatSrv.Close()

	client := NewSarvamClient("test-key")
	client.translateURL = trSrv.URL
	client.chatURL = chatSrv.URL

	res, err := client.Translate(context.Background(), "i want to speak to his brother", "en-to-ta")
	if err != nil {
		t.Fatalf("dual anchor translate failed: %v", err)
	}
	if chatCalls != 2 || !strings.Contains(res.TranslatedText, "தம்பி") {
		t.Fatalf("expected retry correcting gender, got calls=%d res=%+v", chatCalls, res)
	}
}

func TestSarvamTranslateFallbackPrefersGenderCompatibleDraft(t *testing.T) {
	trSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req translateReq
		_ = json.NewDecoder(r.Body).Decode(&req)
		if req.Model == sarvamTranslateMod {
			_ = json.NewEncoder(w).Encode(translateResp{TranslatedText: "மகள்"}) // wrong for "son"
			return
		}
		_ = json.NewEncoder(w).Encode(translateResp{TranslatedText: "மகன்"}) // right for "son"
	}))
	defer trSrv.Close()

	chatSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{
				{"message": map[string]string{"content": `{"translated_text":"","romanized":""}`}},
			},
		})
	}))
	defer chatSrv.Close()

	client := NewSarvamClient("test-key")
	client.translateURL = trSrv.URL
	client.chatURL = chatSrv.URL

	res, err := client.Translate(context.Background(), "son", "en-to-ta")
	if err != nil {
		t.Fatalf("expected gender-safe fallback, got err=%v", err)
	}
	if res.TranslatedText != "மகன்" {
		t.Fatalf("expected மகன் from mayura draft, got %+v", res)
	}
}

func TestSarvamTranslateRejectsPlaceholdersAndFallsBackToDraft(t *testing.T) {
	trSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req translateReq
		_ = json.NewDecoder(r.Body).Decode(&req)
		if req.Model == sarvamTranslateMod {
			_ = json.NewEncoder(w).Encode(translateResp{TranslatedText: "எனக்கு கத்தரிக்காய் கிடைக்குமா?"})
			return
		}
		w.WriteHeader(http.StatusInternalServerError)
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
		t.Fatalf("expected fallback to draft, got err=%v", err)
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

func TestSarvamTranslateReturnsUnusableOutputWithoutDrafts(t *testing.T) {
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
