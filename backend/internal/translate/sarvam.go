package translate

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
	"unicode"
)

const (
	defaultTranslateURL    = "https://api.sarvam.ai/translate"
	defaultTransliterateURL = "https://api.sarvam.ai/transliterate"
)

// ErrUnavailable indicates translation is not configured on the server.
var ErrUnavailable = errors.New("translation service unavailable")

// Result holds translated text and optional spoken-Tamil romanization.
type Result struct {
	TranslatedText string `json:"translated_text"`
	Romanized      string `json:"romanized,omitempty"`
	Direction      string `json:"direction"`
	Cached         bool   `json:"cached"`
}

// Translator translates between English and spoken Tamil.
type Translator interface {
	Translate(ctx context.Context, text, direction string) (Result, error)
}

type SarvamClient struct {
	apiKey          string
	translateURL    string
	transliterateURL string
	httpClient      *http.Client
}

// NewSarvamClient creates a Sarvam AI translation client for spoken Tamil.
func NewSarvamClient(apiKey string) *SarvamClient {
	return &SarvamClient{
		apiKey:           strings.TrimSpace(apiKey),
		translateURL:     defaultTranslateURL,
		transliterateURL: defaultTransliterateURL,
		httpClient:       &http.Client{Timeout: 10 * time.Second},
	}
}

type translateReq struct {
	Input              string `json:"input"`
	SourceLanguageCode string `json:"source_language_code"`
	TargetLanguageCode string `json:"target_language_code"`
	Model              string `json:"model"`
	Mode               string `json:"mode"`
}

type translateResp struct {
	TranslatedText string `json:"translated_text"`
}

type transliterateReq struct {
	Input              string `json:"input"`
	SourceLanguageCode string `json:"source_language_code"`
	TargetLanguageCode string `json:"target_language_code"`
	SpokenForm         bool   `json:"spoken_form,omitempty"`
}

type transliterateResp struct {
	TransliteratedText string `json:"transliterated_text"`
}

func (c *SarvamClient) Translate(ctx context.Context, text, direction string) (Result, error) {
	if c.apiKey == "" {
		return Result{}, ErrUnavailable
	}

	if direction == "en-to-ta" {
		tamil, err := c.callTranslate(ctx, text, "en-IN", "ta-IN")
		if err != nil {
			return Result{}, err
		}
		romanized, _ := c.callTransliterate(ctx, tamil, "ta-IN", "en-IN", false)
		return Result{
			TranslatedText: tamil,
			Romanized:      romanized,
			Direction:      direction,
		}, nil
	}

	// ta-to-en accepts either Tamil script or Tanglish (romanized Tamil).
	input := text
	romanized := ""
	if containsTamilScript(text) {
		romanized, _ = c.callTransliterate(ctx, text, "ta-IN", "en-IN", false)
	} else {
		if tamilScript, err := c.callTransliterate(ctx, text, "en-IN", "ta-IN", true); err == nil && tamilScript != "" {
			input = tamilScript
			romanized = text
		}
	}

	english, err := c.callTranslate(ctx, input, "ta-IN", "en-IN")
	if err != nil {
		return Result{}, err
	}
	return Result{
		TranslatedText: english,
		Romanized:      romanized,
		Direction:      direction,
	}, nil
}

func (c *SarvamClient) callTranslate(ctx context.Context, input, src, tgt string) (string, error) {
	var out translateResp
	err := c.postJSON(ctx, c.translateURL, translateReq{
		Input:              input,
		SourceLanguageCode: src,
		TargetLanguageCode: tgt,
		Model:              "mayura:v1",
		Mode:               "modern-colloquial",
	}, &out)
	if err != nil {
		return "", err
	}
	if strings.TrimSpace(out.TranslatedText) == "" {
		return "", fmt.Errorf("sarvam translate returned empty output")
	}
	return strings.TrimSpace(out.TranslatedText), nil
}

func (c *SarvamClient) callTransliterate(ctx context.Context, input, src, tgt string, spokenForm bool) (string, error) {
	var out transliterateResp
	err := c.postJSON(ctx, c.transliterateURL, transliterateReq{
		Input:              input,
		SourceLanguageCode: src,
		TargetLanguageCode: tgt,
		SpokenForm:         spokenForm,
	}, &out)
	if err != nil {
		return "", err
	}
	return strings.TrimSpace(out.TransliteratedText), nil
}

func (c *SarvamClient) postJSON(ctx context.Context, endpoint string, payload any, out any) error {
	body, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("api-subscription-key", c.apiKey)
	req.Header.Set("Content-Type", "application/json")

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("sarvam request failed: %w", err)
	}
	defer resp.Body.Close()

	respBytes, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return fmt.Errorf("sarvam read failed: %w", err)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("sarvam returned %d: %s", resp.StatusCode, strings.TrimSpace(string(respBytes)))
	}
	return json.Unmarshal(respBytes, out)
}

func containsTamilScript(s string) bool {
	for _, r := range s {
		if unicode.In(r, unicode.Tamil) {
			return true
		}
	}
	return false
}
