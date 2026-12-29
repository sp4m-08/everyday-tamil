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
	"sync"
	"time"
	"unicode"
	"unicode/utf8"
)

const (
	defaultChatURL      = "https://api.sarvam.ai/v1/chat/completions"
	defaultTranslateURL = "https://api.sarvam.ai/translate"
	sarvamModel         = "sarvam-105b"
	sarvamTranslateMod  = "sarvam-translate:v1"
	sarvamMayuraMod     = "mayura:v1"

	enToTaRefereePrompt = `You are a strict spoken Chennai Tamil translator and referee (polite neenga form).
You receive an English sentence plus machine draft(s). A draft may have a wrong word, WRONG GENDER, or hallucination.
Rules:
1. Check EVERY word and GENDER strictly against English — NEVER copy a wrong draft.
   Kinship: brother=தம்பி (younger/little) or அண்ணா (older/general), sister=தங்கச்சி (younger) or அக்கா (older/general), son=மகன்/பையன், daughter=மகள்/பொண்ணு, father=அப்பா, mother=அம்மா, husband=புருஷன்/கணவர், wife=மனைவி.
2. NEVER write slashes like "தம்பி/தங்கச்சி" — pick the ONE exact word matching English.
3. Use natural everyday spoken Chennai Tamil (சிறிய->சின்ன, செய்து->செஞ்சு, நில்லுங்கள்->நில்லுங்க, எப்போது->எப்போ, மிகவும்->ரொம்ப, தள்ளுபடி->discount, மருந்தகம்->மெடிக்கல் ஷாப், வேண்டும்->வேணும், வேண்டாம்->வேண்டாம்/வேணாம்).
4. Keep these English words in Tamil: left (லெஃப்ட்), right (ரைட்), open (ஓபன்), close (க்ளோஸ்), auto, bus, signal, UPI, Rs, discount. Never write "இடது"/"வலது" or "திறக்கும்"/"திறப்பாங்க" for shops.
5. NEVER output Hindi words. Preserve positive/negative polarity and pronouns (எனக்கு = for me, உங்களுக்கு = for you).
6. For romanized, write plain ASCII English letters ONLY (no accents/macrons like ā or ḷ) matching translated_text word-for-word.
Return strict JSON only: {"translated_text":"...","romanized":"..."}.

Examples:
English: go straight and turn right -> {"translated_text":"நேரா போயிட்டு ரைட் பக்கம் திரும்புங்க.","romanized":"Naeraa poyittu right pakkam thirumbunga."}
English: when will this pharmacy open? -> {"translated_text":"இந்த மெடிக்கல் ஷாப் எப்போ ஓபன் ஆகும்?","romanized":"Indha medical shop eppo open aagum?"}`

	enToTaPrompt = `You are a spoken Tamil translator for non-Tamil speakers in Chennai.
Translate English into natural everyday spoken Tamil (polite neenga form). NEVER output Hindi words or slashes.
Keep common English words locals use (left, right, open, close, auto, bus, signal, UPI, Rs, discount).
Return strict JSON only: {"translated_text":"<Tamil script>","romanized":"<plain ASCII English letters>"}.`

	taToEnRefereePrompt = `Given Tamil text and machine English draft(s), return the single most accurate natural English meaning plus easy plain-ASCII English-letter pronunciation of the Tamil text.
Preserve positive/negative polarity and gender. Return strict JSON only: {"translated_text":"<natural English>","romanized":"<ASCII pronunciation>"}.`

	taToEnPrompt = `You translate Tamil script or romanized Tamil (Tanglish) into clear, natural English.
ALWAYS translate the meaning into English; never echo the Tamil input. Preserve positive/negative polarity and gender.
Return strict JSON only: {"translated_text":"<English translation>","romanized":"<plain ASCII pronunciation>"}.`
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

// NewSarvamClient creates a Sarvam AI translator using parallel dual anchors + sarvam-105b referee.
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

	var draftA, draftB string
	if direction == "en-to-ta" {
		draftA, draftB = c.fetchDualDrafts(ctx, text, "en-IN", "ta-IN", true)
	} else if containsTamilScript(text) {
		draftA, draftB = c.fetchDualDrafts(ctx, text, "ta-IN", "en-IN", false)
	}

	sysPrompt, userPrompt, retrySuffix := buildPrompts(text, direction, draftA, draftB)

	for attempt := 0; attempt < 2; attempt++ {
		prompt := sysPrompt
		temp := 0.0
		if attempt == 1 {
			prompt += retrySuffix
			temp = 0.15
		}

		parsed, err := c.requestOnce(ctx, prompt, userPrompt, temp)
		if err != nil {
			continue
		}
		if isValidTranslation(text, direction, draftA, draftB, parsed) {
			return Result{
				TranslatedText: parsed.TranslatedText,
				Romanized:      parsed.Romanized,
				Direction:      direction,
			}, nil
		}
	}

	// Pick the gender-compatible draft if the referee failed twice.
	if fallback := pickFallbackDraft(text, direction, draftA, draftB); fallback != "" {
		return Result{
			TranslatedText: fallback,
			Direction:      direction,
		}, nil
	}
	return Result{}, fmt.Errorf("%w (%s)", ErrUnusableOutput, direction)
}

func (c *SarvamClient) fetchDualDrafts(ctx context.Context, text, src, tgt string, requireTamil bool) (string, string) {
	var draftA, draftB string
	var wg sync.WaitGroup
	wg.Add(2)
	go func() {
		defer wg.Done()
		if a, err := c.callDedicatedTranslate(ctx, text, src, tgt, sarvamTranslateMod); err == nil {
			if !requireTamil || containsTamilScript(a) {
				draftA = a
			}
		}
	}()
	go func() {
		defer wg.Done()
		if b, err := c.callDedicatedTranslate(ctx, text, src, tgt, sarvamMayuraMod); err == nil {
			if !requireTamil || containsTamilScript(b) {
				draftB = b
			}
		}
	}()
	wg.Wait()
	return draftA, draftB
}

func buildPrompts(text, direction, draftA, draftB string) (sysPrompt, userPrompt, retrySuffix string) {
	hasDraft := draftA != "" || draftB != ""
	var sb strings.Builder
	if direction == "ta-to-en" {
		retrySuffix = "\nIMPORTANT: Return natural English meaning matching exact gender and polarity; no empty or placeholder output."
		if !hasDraft {
			return taToEnPrompt, "Translate to natural English: " + text, retrySuffix
		}
		sb.WriteString("Tamil: ")
		sb.WriteString(text)
		if draftA != "" {
			sb.WriteString("\nDraft A: ")
			sb.WriteString(draftA)
		}
		if draftB != "" {
			sb.WriteString("\nDraft B: ")
			sb.WriteString(draftB)
		}
		return taToEnRefereePrompt, sb.String(), retrySuffix
	}

	retrySuffix = "\nIMPORTANT: Verify exact GENDER against English (brother=தம்பி/அண்ணா, son=மகன்/பையன், sister=தங்கச்சி/அக்கா, daughter=மகள்/பொண்ணு). No slashes, no placeholders, no Hindi."
	if !hasDraft {
		return enToTaPrompt, "Translate to spoken Tamil: " + text, retrySuffix
	}
	sb.WriteString("English: ")
	sb.WriteString(text)
	if draftA != "" {
		sb.WriteString("\nDraft A: ")
		sb.WriteString(draftA)
	}
	if draftB != "" {
		sb.WriteString("\nDraft B: ")
		sb.WriteString(draftB)
	}
	return enToTaRefereePrompt, sb.String(), retrySuffix
}

func (c *SarvamClient) callDedicatedTranslate(ctx context.Context, text, src, tgt, model string) (string, error) {
	payload := translateReq{
		Input:              text,
		SourceLanguageCode: src,
		TargetLanguageCode: tgt,
		Mode:               "formal",
		Model:              model,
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

func isValidTranslation(input, direction, draftA, draftB string, out parsedTranslation) bool {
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
		if strings.Contains(out.TranslatedText, "/") {
			return false
		}
		if out.Romanized != "" && normalizedSame(out.Romanized, input) {
			return false
		}
		if hasKinshipGenderConflict(input, out.TranslatedText) {
			return false
		}
		ref := draftA
		if len(draftB) > len(ref) {
			ref = draftB
		}
		if refLen := utf8.RuneCountInString(ref); refLen > 12 {
			if utf8.RuneCountInString(out.TranslatedText)*3 < refLen {
				return false
			}
		}
	}
	return true
}

func pickFallbackDraft(input, direction, draftA, draftB string) string {
	if direction == "en-to-ta" {
		// Prefer mayura (draftB) when sarvam-translate (draftA) conflicts on kinship gender.
		if draftA != "" && !hasKinshipGenderConflict(input, draftA) {
			return draftA
		}
		if draftB != "" && !hasKinshipGenderConflict(input, draftB) {
			return draftB
		}
		if draftA != "" {
			return draftA
		}
		return draftB
	}
	if draftA != "" {
		return draftA
	}
	return draftB
}

var (
	enMaleOnlyTerms   = []string{"brother", "brothers", "son", "sons", "father", "dad", "husband", "uncle", "boyfriend", "nephew", "grandfather"}
	enFemaleOnlyTerms = []string{"sister", "sisters", "daughter", "daughters", "mother", "mom", "wife", "aunt", "girlfriend", "niece", "grandmother"}
	taFemaleKinship   = []string{"சகோதரி", "அக்கா", "தங்கை", "தங்கச்சி", "மகள்", "பொண்ணு", "அம்மா", "மனைவி", "பொண்டாட்டி", "பாட்டி"}
	taMaleKinship     = []string{"சகோதரர்", "அண்ணா", "அண்ணன்", "தம்பி", "மகன்", "பையன்", "அப்பா", "கணவர்", "புருஷன்", "தாத்தா"}
)

// hasKinshipGenderConflict catches sarvam-translate:v1's brother->sister and son->daughter inversions.
func hasKinshipGenderConflict(enInput, taOutput string) bool {
	words := make(map[string]struct{})
	for _, tok := range strings.FieldsFunc(strings.ToLower(enInput), func(r rune) bool {
		return !unicode.IsLetter(r)
	}) {
		words[tok] = struct{}{}
	}
	hasMale := containsAnyKey(words, enMaleOnlyTerms)
	hasFemale := containsAnyKey(words, enFemaleOnlyTerms)
	if hasMale == hasFemale {
		return false
	}
	if hasMale {
		for _, bad := range taFemaleKinship {
			if strings.Contains(taOutput, bad) {
				return true
			}
		}
	}
	if hasFemale {
		for _, bad := range taMaleKinship {
			if strings.Contains(taOutput, bad) {
				return true
			}
		}
	}
	return false
}

func containsAnyKey(set map[string]struct{}, keys []string) bool {
	for _, k := range keys {
		if _, ok := set[k]; ok {
			return true
		}
	}
	return false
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
