package translate

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestSarvamTranslateEnToTaAndTaToEn(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("api-subscription-key") != "test-key" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		switch r.URL.Path {
		case "/translate":
			var req translateReq
			_ = json.NewDecoder(r.Body).Decode(&req)
			if req.Mode != "modern-colloquial" || req.Model != "mayura:v1" {
				t.Fatalf("unexpected translate params: %+v", req)
			}
			if req.SourceLanguageCode == "en-IN" {
				_ = json.NewEncoder(w).Encode(translateResp{TranslatedText: "தண்ணி குடுங்க"})
				return
			}
			_ = json.NewEncoder(w).Encode(translateResp{TranslatedText: "Please give water"})
		case "/transliterate":
			var req transliterateReq
			_ = json.NewDecoder(r.Body).Decode(&req)
			if req.SourceLanguageCode == "ta-IN" {
				_ = json.NewEncoder(w).Encode(transliterateResp{TransliteratedText: "thanni kudunga"})
				return
			}
			_ = json.NewEncoder(w).Encode(transliterateResp{TransliteratedText: "தண்ணி குடுங்க"})
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer srv.Close()

	client := NewSarvamClient("test-key")
	client.translateURL = srv.URL + "/translate"
	client.transliterateURL = srv.URL + "/transliterate"

	res, err := client.Translate(context.Background(), "Give me water", "en-to-ta")
	if err != nil {
		t.Fatalf("en-to-ta failed: %v", err)
	}
	if res.TranslatedText != "தண்ணி குடுங்க" || res.Romanized != "thanni kudunga" {
		t.Fatalf("unexpected en-to-ta result: %+v", res)
	}

	res2, err := client.Translate(context.Background(), "thanni kudunga", "ta-to-en")
	if err != nil {
		t.Fatalf("ta-to-en failed: %v", err)
	}
	if res2.TranslatedText != "Please give water" || res2.Romanized != "thanni kudunga" {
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
