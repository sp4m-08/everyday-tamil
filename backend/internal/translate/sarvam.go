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
	"unicode/utf8"
)

const (
	defaultChatURL      = "https://api.sarvam.ai/v1/chat/completions"
	defaultTranslateURL = "https://api.sarvam.ai/translate"
	sarvamModel         = "sarvam-105b"
	sarvamTranslateMod  = "sarvam-translate:v1"

	enToTaAnchoredPrompt = `Convert the given Accurate Tamil translation into natural everyday spoken Chennai Tamil (polite neenga form, pechu thamizh) AND write its English-letter pronunciation.
Rules:
- Keep EVERY noun's exact meaning from Accurate Tamil. NEVER invent, drop, or swap nouns. NEVER output Hindi words.
- Soften formal words to spoken Tamil: சிறிய -> சின்ன, செய்து -> செஞ்சு, நில்லுங்கள் -> நில்லுங்க, எப்போது -> எப்போ, மிகவும்/இவ்வளவு -> ரொம்ப, இருக்கிறதா -> இருக்கா, இருக்கிறது -> இருக்கு, மகள் -> பொண்ணு, தள்ளுபடி -> discount.
- Only keep common English words locals use: left (லெஃப்ட்), right (ரைட்), open (ஓபன்), close (க்ளோஸ்), auto, bus, signal, UPI, Rs, discount.
- Do NOT write "இடது"/"வலது" (use லெஃப்ட்/ரைட்) and do NOT write "திறப்பாங்க"/"திறக்கும்" for shops (use ஓபன் ஆகும்/ஓபன் பண்ணுவாங்க).
- Preserve positive/negative polarity and pronouns (எனக்கு = for me, உங்களுக்கு = for you).
- Return strict JSON only: {"translated_text":"...","romanized":"..."} with real Tamil script and matching English-letter pronunciation.

Examples:
English: daughter | Accurate Tamil: மகள் -> {"translated_text":"பொண்ணு","romanized":"Ponnu"}
English: please stop over here | Accurate Tamil: தயவுசெய்து இங்கே நில்லுங்கள். -> {"translated_text":"தயவுசெஞ்சு இங்க நில்லுங்க.","romanized":"Thayavu senju inga nillunga."}
English: go straight and turn right | Accurate Tamil: நேராகப் போய் வலது பக்கம் திரும்புங்கள். -> {"translated_text":"நேரா போயிட்டு ரைட் பக்கம் திரும்புங்க.","romanized":"Naeraa poyittu right pakkam thirumbunga."}
English: when will this pharmacy open? | Accurate Tamil: இந்த மருந்தகம் எப்போது திறக்கும்? -> {"translated_text":"இந்த மெடிக்கல் ஷாப் எப்போ ஓபன் ஆகும்?","romanized":"Indha medical shop eppo open aagum?"}`

	enToTaPrompt = `You are a spoken Tamil translator for non-Tamil speakers in Chennai.
Translate English into natural everyday spoken Tamil (polite neenga form, pechu thamizh). NEVER output Hindi words.
Only keep common English words locals use (left, right, open, close, auto, bus, signal, UPI, Rs, discount).
Return strict JSON only: {"translated_text":"<Tamil script>","romanized":"<spoken Tamil in English letters>"}.`

	taToEnAnchoredPrompt = `Given Tamil text and its Accurate English translation, return the cleanest natural English meaning plus an easy English-letter pronunciation of the Tamil text.
Preserve positive/negative polarity. Return strict JSON only: {"translated_text":"<natural English>","romanized":"<Tamil pronunciation in English letters>"}.`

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
	apiKey       string
	chatURL      string
	translateURL string
	httpClient   *http.Client
}

// NewSarvamClient creates a Sarvam AI translation client anchored with sarvam-translate:v1.
func NewSarvamClient(apiKey string) *SarvamClient {
	return &SarvamClient{
		apiKey:       strings.TrimSpace(apiKey),
		chatURL:      defaultChatURL,
		translateURL: defaultTranslateURL,
		httpClient:   &http.Client{Timeout: 6 * time.Second},
	}
}

type translateReq struct {
	Input              string `json:"input"`
	SourceLanguageCode string `json:"source_language_code"`
	TargetLanguageCode string `json:"target_language_code"`
	Mode               string `json:"mode"`
	Model              string `json:"model"`
}

type translateResp struct {
	TranslatedText string `json:"translated_text"`
}

type chatReq struct {
	Model          string        `json:"model"`
	Temperature    float64       `json:"temperature"`
	MaxTokens      int           `json:"max_tokens"`
	ResponseFormat responseFmt   `json:"response_format"`
	Messages       []chatMessage `json:"messages"`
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

	var anchor string
	if direction == "en-to-ta" {
		if a, err := c.callDedicatedTranslate(ctx, text, "en-IN", "ta-IN"); err == nil && containsTamilScript(a) {
			anchor = a
		}
	} else if containsTamilScript(text) {
		if a, err := c.callDedicatedTranslate(ctx, text, "ta-IN", "en-IN"); err == nil && strings.TrimSpace(a) != "" {
			anchor = a
		}
	}

	sysPrompt, userPrompt, retrySuffix := buildPrompts(text, direction, anchor)

	for attempt := 0; attempt < 2; attempt++ {
		prompt := sysPrompt
		temp := 0.0
		if attempt == 1 {
			prompt += retrySuffix
			temp = 0.1
		}

		parsed, err := c.requestOnce(ctx, prompt, userPrompt, temp)
		if err != nil {
			continue
		}
		if isValidTranslation(text, direction, anchor, parsed) {
			return Result{
				TranslatedText: parsed.TranslatedText,
				Romanized:      parsed.Romanized,
				Direction:      direction,
			}, nil
		}
	}

	// Fall back to the verified sarvam-translate:v1 output rather than failing or hallucinating.
	if anchor != "" {
		return Result{
			TranslatedText: anchor,
			Direction:      direction,
		}, nil
	}
	return Result{}, fmt.Errorf("%w (%s)", ErrUnusableOutput, direction)
}

func buildPrompts(text, direction, anchor string) (sysPrompt, userPrompt, retrySuffix string) {
	if direction == "ta-to-en" {
		retrySuffix = "\nIMPORTANT: Return natural English meaning; do not return the original input unchanged or placeholder dots."
		if anchor != "" {
			return taToEnAnchoredPrompt, fmt.Sprintf("Tamil: %s\nAccurate English: %s", text, anchor), retrySuffix
		}
		return taToEnPrompt, "Translate to natural English: " + text, retrySuffix
	}

	retrySuffix = "\nIMPORTANT: Do NOT output placeholders, Hindi words, or echoed English. Keep every noun from the source."
	if anchor != "" {
		return enToTaAnchoredPrompt, fmt.Sprintf("English: %s\nAccurate Tamil: %s", text, anchor), retrySuffix
	}
	return enToTaPrompt, "Translate to spoken Tamil: " + text, retrySuffix
}

func (c *SarvamClient) callDedicatedTranslate(ctx context.Context, text, src, tgt string) (string, error) {
	payload := translateReq{
		Input:              text,
		SourceLanguageCode: src,
		TargetLanguageCode: tgt,
		Mode:               "formal",
		Model:              sarvamTranslateMod,
	}
	var resp translateResp
	if err := c.postJSON(ctx, c.translateURL, payload, &resp); err != nil {
		return "", err
	}
	return strings.TrimSpace(resp.TranslatedText), nil
}

func (c *SarvamClient) requestOnce(ctx context.Context, sysPrompt, userPrompt string, temperature float64) (parsedTranslation, error) {
	payload := chatReq{
		Model:          sarvamModel,
		Temperature:    temperature,
		MaxTokens:      400,
		ResponseFormat: responseFmt{Type: "json_object"},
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

func isValidTranslation(input, direction, anchor string, out parsedTranslation) bool {
	if out.TranslatedText == "" || strings.Trim(out.TranslatedText, ".… ") == "" {
		return false
	}
	if out.Romanized != "" && strings.Trim(out.Romanized, ".… ") == "" {
		return false
	}
	if normalizedSame(out.TranslatedText, input) {
		return false
	}
	if direction == "en-to-ta" {
		if !containsTamilScript(out.TranslatedText) {
			return false
		}
		if out.Romanized != "" && normalizedSame(out.Romanized, input) {
			return false
		}
		if anchor != "" {
			anchorLen := utf8.RuneCountInString(anchor)
			outLen := utf8.RuneCountInString(out.TranslatedText)
			if anchorLen > 12 && outLen*3 < anchorLen {
				return false
			}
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
