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
)

const (
	defaultChatURL = "https://api.sarvam.ai/v1/chat/completions"
	sarvamModel    = "sarvam-105b"

	enToTaPrompt = `Translate English into everyday spoken Chennai Tamil (colloquial pechu thamizh, polite neenga form). Preserve exact positive/negative meaning. Keep common English loanwords (auto, bus, UPI, Central, ticket). Use everyday spoken words like evlo/nillunga/nirthunga/kudunga instead of formal words like evvalavu/kattanam/thayavu seithu. Return strict JSON only: {"translated_text":"<Tamil script>","romanized":"<easy English pronunciation>"}`
	taToEnPrompt = `Translate Tamil script or romanized Tamil (Tanglish) into clear, natural English. Preserve exact positive/negative meaning. Return strict JSON only: {"translated_text":"<English>","romanized":"<easy English pronunciation of the Tamil>"}`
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
	apiKey     string
	chatURL    string
	httpClient *http.Client
}

// NewSarvamClient creates a Sarvam AI translation client for spoken Tamil.
func NewSarvamClient(apiKey string) *SarvamClient {
	return &SarvamClient{
		apiKey:     strings.TrimSpace(apiKey),
		chatURL:    defaultChatURL,
		httpClient: &http.Client{Timeout: 12 * time.Second},
	}
}

type chatReq struct {
	Model           string        `json:"model"`
	Temperature     float64       `json:"temperature"`
	MaxTokens       int           `json:"max_tokens"`
	ReasoningEffort string        `json:"reasoning_effort"`
	ResponseFormat  responseFmt   `json:"response_format"`
	Messages        []chatMessage `json:"messages"`
}

type responseFmt struct {
	Type string `json:"type"`
}

type chatMessage struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

type chatResp struct {
	Choices []struct {
		Message struct {
			Content string `json:"content"`
		} `json:"message"`
	} `json:"choices"`
}

type parsedTranslation struct {
	TranslatedText string `json:"translated_text"`
	Romanized      string `json:"romanized"`
}

func (c *SarvamClient) Translate(ctx context.Context, text, direction string) (Result, error) {
	if c.apiKey == "" {
		return Result{}, ErrUnavailable
	}

	sysPrompt := enToTaPrompt
	if direction == "ta-to-en" {
		sysPrompt = taToEnPrompt
	}

	payload := chatReq{
		Model:           sarvamModel,
		Temperature:     0,
		MaxTokens:       600,
		ReasoningEffort: "low",
		ResponseFormat:  responseFmt{Type: "json_object"},
		Messages: []chatMessage{
			{Role: "system", Content: sysPrompt},
			{Role: "user", Content: text},
		},
	}

	var raw chatResp
	if err := c.postJSON(ctx, c.chatURL, payload, &raw); err != nil {
		return Result{}, err
	}
	if len(raw.Choices) == 0 {
		return Result{}, fmt.Errorf("sarvam returned no translation choices")
	}

	content := strings.TrimSpace(raw.Choices[0].Message.Content)
	content = strings.TrimPrefix(content, "```json")
	content = strings.TrimPrefix(content, "```")
	content = strings.TrimSuffix(content, "```")
	content = strings.TrimSpace(content)

	var parsed parsedTranslation
	if err := json.Unmarshal([]byte(content), &parsed); err != nil {
		return Result{}, fmt.Errorf("invalid sarvam translation JSON: %w", err)
	}
	parsed.TranslatedText = strings.TrimSpace(parsed.TranslatedText)
	parsed.Romanized = strings.TrimSpace(parsed.Romanized)
	if parsed.TranslatedText == "" {
		return Result{}, fmt.Errorf("sarvam returned empty translation")
	}

	return Result{
		TranslatedText: parsed.TranslatedText,
		Romanized:      parsed.Romanized,
		Direction:      direction,
	}, nil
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
