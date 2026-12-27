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
	defaultChatURL = "https://api.sarvam.ai/v1/chat/completions"
	sarvamModel    = "sarvam-105b"

	enToTaPrompt = `You are a spoken Tamil translator for non-Tamil speakers in Chennai.
ALWAYS translate the user's English sentence into natural everyday spoken Tamil (polite neenga form, pechu thamizh).
Do NOT echo the English sentence and do NOT phonetically transliterate English sentences into Tamil letters.
Only keep common single English words locals use (auto, bus, car, service, UPI, Rs, left, right, signal, open, close).
For directions, always use "left" (லெஃப்ட்) and "right" (ரைட்) — never formal இடது (idathu) or வலது (valathu).
For shops/doors opening or closing, use "open" (ஓபன், e.g. open pannuvaanga / open aagum) and "close" (க்ளோஸ்) — never formal திறப்பாங்க (thirappaanga).
Return strict JSON only: {"translated_text":"<Tamil script translation>","romanized":"<spoken Tamil in English letters>"}.

Examples:
English: please stop over here -> {"translated_text":"இங்க நில்லுங்க","romanized":"Inga nillunga"}
English: can you give me Rs 100 -> {"translated_text":"100 ரூபாய் கொடுக்க முடியுமா?","romanized":"100 rooba kodukka mudiyuma?"}
English: its so warm -> {"translated_text":"ரொம்ப வெக்கையா இருக்கு","romanized":"Romba vekkaiya irukku"}
English: go straight and turn right -> {"translated_text":"நேரா போய் ரைட் பக்கம் திரும்புங்க","romanized":"Naeraa poy right pakkam thirumbunga"}`

	taToEnPrompt = `You translate Tamil script or romanized Tamil (Tanglish) into clear, natural English.
ALWAYS translate the meaning into English; never echo the Tamil input. Preserve positive/negative polarity.
Return strict JSON only: {"translated_text":"<English translation>","romanized":"<easy English pronunciation of the Tamil>"}.`
)

// ErrUnavailable indicates translation is not configured on the server.
var ErrUnavailable = errors.New("translation service unavailable")

// ErrUnusableOutput indicates the provider replied with echoed or untranslated output.
var ErrUnusableOutput = errors.New("could not produce a valid translation")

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
		httpClient: &http.Client{Timeout: 8 * time.Second},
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
	userPrompt := "Translate to spoken Tamil: " + text
	retrySuffix := "\nIMPORTANT: Do NOT echo or phonetically transliterate English. Translate the full meaning into real Tamil words in Tamil script and spoken romanized Tamil."
	if direction == "ta-to-en" {
		sysPrompt = taToEnPrompt
		userPrompt = "Translate to natural English: " + text
		retrySuffix = "\nIMPORTANT: Translate the full meaning into natural English; do not return the original input unchanged."
	}

	for attempt := 0; attempt < 2; attempt++ {
		prompt := sysPrompt
		temp := 0.0
		if attempt == 1 {
			prompt += retrySuffix
			temp = 0.2
		}

		parsed, err := c.requestOnce(ctx, prompt, userPrompt, temp)
		if err != nil {
			if attempt == 1 {
				return Result{}, err
			}
			continue
		}
		if isValidTranslation(text, direction, parsed) {
			return Result{
				TranslatedText: parsed.TranslatedText,
				Romanized:      parsed.Romanized,
				Direction:      direction,
			}, nil
		}
	}

	return Result{}, fmt.Errorf("%w (%s)", ErrUnusableOutput, direction)
}

func (c *SarvamClient) requestOnce(ctx context.Context, sysPrompt, userPrompt string, temperature float64) (parsedTranslation, error) {
	payload := chatReq{
		Model:           sarvamModel,
		Temperature:     temperature,
		MaxTokens:       600,
		ReasoningEffort: "low",
		ResponseFormat:  responseFmt{Type: "json_object"},
		Messages: []chatMessage{
			{Role: "system", Content: sysPrompt},
			{Role: "user", Content: userPrompt},
		},
	}

	var raw chatResp
	if err := c.postJSON(ctx, c.chatURL, payload, &raw); err != nil {
		return parsedTranslation{}, err
	}
	if len(raw.Choices) == 0 {
		return parsedTranslation{}, fmt.Errorf("sarvam returned no translation choices")
	}

	content := strings.TrimSpace(raw.Choices[0].Message.Content)
	content = strings.TrimPrefix(content, "```json")
	content = strings.TrimPrefix(content, "```")
	content = strings.TrimSuffix(content, "```")
	content = strings.TrimSpace(content)

	var parsed parsedTranslation
	if err := json.Unmarshal([]byte(content), &parsed); err != nil {
		return parsedTranslation{}, fmt.Errorf("invalid sarvam translation JSON: %w", err)
	}
	parsed.TranslatedText = strings.TrimSpace(parsed.TranslatedText)
	parsed.Romanized = strings.TrimSpace(parsed.Romanized)
	if parsed.TranslatedText == "" {
		return parsedTranslation{}, fmt.Errorf("sarvam returned empty translation")
	}
	return parsed, nil
}

func isValidTranslation(input, direction string, out parsedTranslation) bool {
	if out.TranslatedText == "" || normalizedSame(out.TranslatedText, input) {
		return false
	}
	if direction == "en-to-ta" {
		if !containsTamilScript(out.TranslatedText) {
			return false
		}
		if out.Romanized != "" && normalizedSame(out.Romanized, input) {
			return false
		}
	}
	return true
}

func containsTamilScript(s string) bool {
	for _, r := range s {
		if unicode.In(r, unicode.Tamil) {
			return true
		}
	}
	return false
}

func normalizedSame(a, b string) bool {
	clean := func(s string) string {
		var b strings.Builder
		for _, r := range strings.ToLower(strings.TrimSpace(s)) {
			if unicode.IsLetter(r) || unicode.IsDigit(r) {
				b.WriteRune(r)
			}
		}
		return b.String()
	}
	ca, cb := clean(a), clean(b)
	return ca != "" && ca == cb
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
