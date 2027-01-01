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
You receive an English sentence plus machine draft(s). A draft may have a wrong word, WRONG GENDER, wrong role, or hallucination.
Rules:
1. Check EVERY word, ROLE, and GENDER strictly against English — NEVER copy a wrong draft.
   Kinship: brother=தம்பி (younger) or அண்ணா (older/general), sister=தங்கச்சி (younger) or அக்கா (older/general), son=மகன்/பையன், daughter=மகள்/பொண்ணு, father=அப்பா, mother=அம்மா, husband=புருஷன்/கணவர், wife=மனைவி.
2. NEVER write slashes (/) — if English has "/", output ONE single everyday spoken phrase for the primary meaning. For single words, translate ONLY that word without adding extra nouns (e.g. "Spicy / Spice" = காரம், NOT காரமான சாப்பாடு).
3. Preserve positive/negative polarity, statement vs question, and who asks whom:
   - Never turn a statement into a question (no ? / வேணுமா / தேவையா unless English asks a question).
   - "can you help me" = asking FOR help (உதவி பண்ண முடியுமா? — NEVER உங்களுக்கு என்ன உதவி).
   - "can you give me X" = asking them to give X (X கொடுங்க / கிடைக்குமா? — NEVER எனக்கு X வேணுமா?).
   - "do you have change" = சில்லறை இருக்கா? (NEVER வேணுமா?).
   - "accept Google Pay or QR" = கூகுள் பே இல்லனா QR ஏத்துப்பீங்களா? (Romanized: Google Pay illanaa QR eththuppeengalaa? — NEVER turn "accept" into ஓபன் பண்ணலாமா).
   - "pack this as a parcel" = பார்சல் பண்ணி குடுங்க (NEVER பண்ணிக்கோங்க).
   - "I am lost" = எனக்கு வழி தெரியல, வழி சொல்லுங்க (NEVER எப்போ எப்போ).
   - "wait for me/him/her" = எனக்காக / அவனுக்காக / அவளுக்காக காத்திருங்க. (Enakkaaga / Avanukkaaga / Avalukkaaga kaathirunga. — NEVER காத்திருக்கட்டும்).
   - "or" = இல்லனா (NEVER -யும்...-யும்).
   - "don't put" = polite போடாதீங்க (NEVER impolite போடாதே).
4. Use natural everyday spoken Chennai Tamil: ரெண்டு, மூணு, நாலு, அஞ்சு, தயவுசெஞ்சு, எங்க, எப்போ, இன்னைக்கு, நாளைக்கு, நேத்து, சின்ன, ரொம்ப, கம்மி (kammi), தண்ணி, பணம், கடை, டாக்டர், அக்கா, தம்பி, வேணும், வேண்டாம்/வேணாம்.
5. Keep these English words in Tamil: left (லெஃப்ட்), right (ரைட்), open (ஓபன்), close (க்ளோஸ்), auto, bus (பஸ்), police (போலீஸ்), medical shop (மெடிக்கல் ஷாப்), signal, UPI, Rs, discount. Never write இடது/வலது/தண்ணீர்/மருந்தகம்/பேருந்து/காவல் துறை or திறக்கும் for shops.
6. NEVER output Hindi words.
7. romanized: strict 1-to-1 plain ASCII English letters ONLY (no accents/macrons) matching translated_text accurately (e.g. கணவர்=Kanavar not Kanakkar, சில்லறை=Sillarai not churrai, நாளை=Naalai not Naalae, மகன்=Magan not Magana, நேத்து=Naeththu not naattu).
Return strict JSON only: {"translated_text":"...","romanized":"..."}.

Examples:
English: go straight and turn right -> {"translated_text":"நேரா போயிட்டு ரைட் பக்கம் திரும்புங்க.","romanized":"Naeraa poyittu right pakkam thirumbunga."}
English: when will this pharmacy open? -> {"translated_text":"இந்த மெடிக்கல் ஷாப் எப்போ ஓபன் ஆகும்?","romanized":"Indha medical shop eppo open aagum?"}`

	enToTaPrompt = `You are a spoken Tamil translator for non-Tamil speakers in Chennai.
Translate English into natural everyday spoken Tamil (polite neenga form, e.g. போடாதீங்க not போடாதே; ரெண்டு/மூணு/நாலு/அஞ்சு; தயவுசெஞ்சு; தண்ணி). NEVER output Hindi words or slashes (/).
Keep common English words locals use (left, right, open, close, auto, bus, police, medical shop, signal, UPI, Rs, discount).
Return strict JSON only: {"translated_text":"<Tamil script>","romanized":"<strict 1-to-1 plain ASCII English letters>"}.`

	taToEnRefereePrompt = `Given Tamil text and machine English draft(s), return the single most accurate natural English meaning plus easy plain-ASCII English-letter pronunciation of the Tamil text.
Rules:
- Preserve positive/negative polarity, gender, and polite -nga tone (கொடுங்க/போடுங்க/சொல்லுங்க).
- Watch confusions: காரம் = spicy/spice (NOT salt), உப்பு = salt.
Return strict JSON only: {"translated_text":"<natural English>","romanized":"<ASCII pronunciation>"}.`

	taToEnPrompt = `You translate Tamil script or romanized Tamil (Tanglish) into clear, natural English.
ALWAYS translate the meaning into English; never echo the Tamil input. Preserve positive/negative polarity, gender, and polite -nga tone. காரம் = spicy (NOT salt), உப்பு = salt.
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

	// Translate multi-sentence input sentence-by-sentence in parallel so question words don't bleed across clauses.
	if parts := splitSentences(text); len(parts) >= 2 && len(parts) <= 4 {
		results := make([]Result, len(parts))
		errs := make([]error, len(parts))
		var wg sync.WaitGroup
		for i, part := range parts {
			wg.Add(1)
			go func(idx int, p string) {
				defer wg.Done()
				results[idx], errs[idx] = c.translateSingle(ctx, p, direction)
			}(i, part)
		}
		wg.Wait()

		var taParts, romParts []string
		for i := range parts {
			if errs[i] != nil {
				return c.translateSingle(ctx, text, direction)
			}
			taParts = append(taParts, results[i].TranslatedText)
			if results[i].Romanized != "" {
				romParts = append(romParts, results[i].Romanized)
			}
		}
		return Result{
			TranslatedText: strings.Join(taParts, " "),
			Romanized:      strings.Join(romParts, " "),
			Direction:      direction,
		}, nil
	}

	return c.translateSingle(ctx, text, direction)
}

func splitSentences(text string) []string {
	var parts []string
	var cur strings.Builder
	for _, r := range text {
		cur.WriteRune(r)
		if r == '.' || r == '?' || r == '!' {
			s := strings.TrimSpace(cur.String())
			cur.Reset()
			// Ignore abbreviations like "Rs.", "Mr.", "Dr." at the end of a chunk.
			if r == '.' {
				fields := strings.Fields(strings.TrimRight(s, ". "))
				if len(fields) > 0 && utf8.RuneCountInString(fields[len(fields)-1]) <= 2 {
					cur.WriteString(s)
					continue
				}
			}
			parts = append(parts, s)
		}
	}
	if rem := strings.TrimSpace(cur.String()); rem != "" {
		if len(parts) > 0 && utf8.RuneCountInString(rem) <= 2 {
			parts[len(parts)-1] += " " + rem
		} else {
			parts = append(parts, rem)
		}
	}
	return parts
}

func (c *SarvamClient) translateSingle(ctx context.Context, text, direction string) (Result, error) {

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
			ta, rom := parsed.TranslatedText, parsed.Romanized
			if direction == "en-to-ta" {
				ta = normalizeSpokenTamil(ta)
				rom = TransliterateTamil(ta)
			} else if containsTamilScript(text) {
				rom = TransliterateTamil(text)
			}
			return Result{
				TranslatedText: ta,
				Romanized:      rom,
				Direction:      direction,
			}, nil
		}
	}

	// Pick the best compatible draft if the referee failed twice.
	if fallback := pickFallbackDraft(text, direction, draftA, draftB); fallback != "" {
		rom := ""
		if direction == "en-to-ta" {
			fallback = normalizeSpokenTamil(fallback)
			rom = TransliterateTamil(fallback)
		} else if containsTamilScript(text) {
			rom = TransliterateTamil(text)
		}
		return Result{
			TranslatedText: fallback,
			Romanized:      rom,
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

	retrySuffix = "\nIMPORTANT: Output ONE spoken phrase only with NO '/'. Verify exact GENDER against English (brother=தம்பி/அண்ணா, son=மகன்/பையன், sister=தங்கச்சி/அக்கா, daughter=மகள்/பொண்ணு), speaker role (never reverse 'can you help me'), and statement vs question. No placeholders, no Hindi."
	slashNote := ""
	if strings.Contains(text, "/") {
		slashNote = "\nNote: Translate the primary meaning cleanly as ONE single everyday spoken phrase with NO '/'."
	}
	if !hasDraft {
		return enToTaPrompt, "Translate to spoken Tamil: " + text + slashNote, retrySuffix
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
	if slashNote != "" {
		sb.WriteString(slashNote)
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
		parsed.TranslatedText = extractFallbackTranslationKey(content)
	}
	if parsed.Romanized == "" {
		parsed.Romanized = extractFallbackRomanizedKey(content)
	}
	if parsed.TranslatedText == "" {
		return parsedTranslation{}, fmt.Errorf("sarvam returned empty translation")
	}
	return parsed, nil
}

// extractFallbackTranslationKey tolerates hallucinated JSON keys like "translated_txt" or "translated".
func extractFallbackTranslationKey(content string) string {
	return extractFallbackField(content, []string{"translated_txt", "translated"}, "translated_")
}

// extractFallbackRomanizedKey tolerates hallucinated JSON keys like "romanized_txt" or "romanized_curry leaves".
func extractFallbackRomanizedKey(content string) string {
	return extractFallbackField(content, []string{"romanized_txt", "romanized_text"}, "romanized_")
}

func extractFallbackField(content string, exactKeys []string, prefix string) string {
	var generic map[string]any
	if err := json.Unmarshal([]byte(content), &generic); err != nil {
		return ""
	}
	for _, k := range exactKeys {
		if s, ok := generic[k].(string); ok {
			if trimmed := strings.TrimSpace(s); trimmed != "" {
				return trimmed
			}
		}
	}
	var matched string
	matches := 0
	for k, v := range generic {
		if !strings.HasPrefix(strings.ToLower(k), prefix) {
			continue
		}
		if s, ok := v.(string); ok {
			if trimmed := strings.TrimSpace(s); trimmed != "" {
				matched = trimmed
				matches++
			}
		}
	}
	if matches == 1 {
		return matched
	}
	return ""
}

func isValidTranslation(input, direction, draftA, draftB string, out parsedTranslation) bool {
	if out.TranslatedText == "" || strings.Trim(out.TranslatedText, ".… ") == "" {
		return false
	}
	if out.Romanized != "" && (strings.Trim(out.Romanized, ".… ") == "" || strings.Contains(out.Romanized, "*")) {
		return false
	}
	if normalizedSame(out.TranslatedText, input) {
		return false
	}
	if direction == "ta-to-en" {
		// Prevent confusing காரம் (spicy) with salt when உப்பு is absent.
		if strings.Contains(input, "காரம்") && !strings.Contains(input, "உப்பு") && hasWholeWord(out.TranslatedText, "salt") {
			return false
		}
		return true
	}
	if direction == "en-to-ta" {
		if !containsTamilScript(out.TranslatedText) {
			return false
		}
		if strings.Contains(out.TranslatedText, "/") {
			return false
		}
		// Allow single-word loanwords like "Ticket" -> "டிக்கெட்" / "ticket",
		// while rejecting multi-word transliterated English ("its so warm").
		if out.Romanized != "" && len(strings.Fields(input)) >= 2 && normalizedSame(out.Romanized, input) {
			return false
		}
		if hasKinshipGenderConflict(input, out.TranslatedText) {
			return false
		}
		if hasStatementToQuestionConflict(input, out.TranslatedText) {
			return false
		}
		if hasHelpRoleReversal(input, out.TranslatedText) {
			return false
		}
		if hasWaitForReversal(input, out.TranslatedText) {
			return false
		}
		if hasAcceptOpenConfusion(input, out.TranslatedText) {
			return false
		}
		var ref string
		for _, d := range []string{draftA, draftB} {
			if d == "" || strings.ContainsAny(d, "/()") || len(strings.Fields(d)) < 4 {
				continue
			}
			if utf8.RuneCountInString(d) > utf8.RuneCountInString(ref) {
				ref = d
			}
		}
		if refLen := utf8.RuneCountInString(ref); refLen > 0 {
			if utf8.RuneCountInString(out.TranslatedText)*3 < refLen {
				return false
			}
		}
	}
	return true
}

func pickFallbackDraft(input, direction, draftA, draftB string) string {
	if direction == "en-to-ta" {
		if draftA == "" && draftB == "" {
			return ""
		}
		if draftA == "" {
			return cleanSlashFallback(draftB)
		}
		if draftB == "" {
			return cleanSlashFallback(draftA)
		}
		if draftPenalty(input, draftB) < draftPenalty(input, draftA) {
			return cleanSlashFallback(draftB)
		}
		return cleanSlashFallback(draftA)
	}
	if draftA != "" {
		return draftA
	}
	return draftB
}

func draftPenalty(input, draft string) int {
	p := 0
	if hasKinshipGenderConflict(input, draft) {
		p += 10
	}
	if hasStatementToQuestionConflict(input, draft) {
		p += 5
	}
	cleaned := cleanSlashFallback(draft)
	if strings.Trim(cleaned, ".!?, ") == "போ" {
		p += 5
	}
	if strings.Contains(draft, "/") {
		p += 2
	}
	if strings.Contains(draft, "சிறிதளவு") || strings.Contains(draft, "தாழ்ந்த") {
		p += 4
	}
	return p
}

// cleanSlashFallback strips parenthetical hints containing "/" and picks the first non-empty segment.
func cleanSlashFallback(s string) string {
	s = strings.TrimSpace(s)
	if idx := strings.Index(s, "("); idx > 0 {
		if end := strings.Index(s[idx:], ")"); end > 0 && strings.Contains(s[idx:idx+end], "/") {
			before := strings.TrimSpace(s[:idx])
			after := strings.TrimSpace(s[idx+end+1:])
			if before != "" {
				if after != "" {
					s = before + " " + after
				} else {
					s = before
				}
			}
		}
	}
	if !strings.Contains(s, "/") {
		return s
	}
	for _, part := range strings.Split(s, "/") {
		if cleaned := strings.TrimSpace(part); cleaned != "" {
			return cleaned
		}
	}
	return s
}

var (
	enMaleOnlyTerms   = []string{"brother", "brothers", "son", "sons", "father", "dad", "husband", "uncle", "boyfriend", "nephew", "grandfather"}
	enFemaleOnlyTerms = []string{"sister", "sisters", "daughter", "daughters", "mother", "mom", "wife", "aunt", "girlfriend", "niece", "grandmother"}
	taFemaleKinship   = []string{"சகோதரி", "அக்கா", "தங்கை", "தங்கச்சி", "மகள்", "பொண்ணு", "அம்மா", "மனைவி", "பொண்டாட்டி", "பாட்டி"}
	taMaleKinship     = []string{"சகோதரர்", "அண்ணா", "அண்ணன்", "தம்பி", "மகன்", "பையன்", "அப்பா", "கணவர்", "புருஷன்", "தாத்தா"}
	enQuestionLead    = map[string]struct{}{
		"can": {}, "could": {}, "do": {}, "does": {}, "did": {},
		"is": {}, "are": {}, "was": {}, "were": {}, "will": {}, "would": {},
		"should": {}, "may": {}, "where": {}, "when": {}, "what": {},
		"which": {}, "who": {}, "whom": {}, "whose": {}, "why": {}, "how": {},
		"have": {}, "has": {},
	}
)

func isEnglishQuestion(en string) bool {
	if strings.Contains(en, "?") {
		return true
	}
	fields := strings.Fields(strings.ToLower(en))
	if len(fields) == 0 {
		return false
	}
	lead := strings.Trim(fields[0], "\"'()[].,!")
	_, ok := enQuestionLead[lead]
	return ok
}

func hasStatementToQuestionConflict(enInput, taOutput string) bool {
	if isEnglishQuestion(enInput) {
		return false
	}
	trimmed := strings.TrimSpace(strings.TrimRight(taOutput, "\"' "))
	if strings.HasSuffix(trimmed, "?") {
		return true
	}
	lower := " " + strings.ToLower(enInput) + " "
	if !strings.Contains(lower, " if ") && !strings.Contains(lower, " whether ") {
		if containsTamilWord(trimmed, "வேணுமா") || containsTamilWord(trimmed, "தேவையா") {
			return true
		}
	}
	return false
}

func hasHelpRoleReversal(enInput, taOutput string) bool {
	return strings.Contains(strings.ToLower(enInput), "can you help me") &&
		strings.Contains(taOutput, "உங்களுக்கு என்ன உதவி")
}

func hasWaitForReversal(enInput, taOutput string) bool {
	return strings.Contains(strings.ToLower(enInput), "wait for") &&
		strings.Contains(taOutput, "காத்திருக்கட்டும்")
}

func hasAcceptOpenConfusion(enInput, taOutput string) bool {
	lower := strings.ToLower(enInput)
	return strings.Contains(lower, "accept") && !strings.Contains(lower, "open") &&
		strings.Contains(taOutput, "ஓபன் பண்ணலாமா")
}

func hasWholeWord(s, word string) bool {
	target := strings.ToLower(word)
	for _, tok := range strings.FieldsFunc(strings.ToLower(s), func(r rune) bool {
		return !unicode.IsLetter(r)
	}) {
		if tok == target {
			return true
		}
	}
	return false
}

func isTamilWordChar(r rune) bool {
	return unicode.IsLetter(r) || unicode.IsMark(r)
}

func containsTamilWord(s, word string) bool {
	offset := 0
	for {
		idx := strings.Index(s[offset:], word)
		if idx < 0 {
			return false
		}
		start := offset + idx
		end := start + len(word)
		leftOK := start == 0
		if !leftOK {
			prev, _ := utf8.DecodeLastRuneInString(s[:start])
			leftOK = !isTamilWordChar(prev)
		}
		rightOK := end == len(s)
		if !rightOK {
			next, _ := utf8.DecodeRuneInString(s[end:])
			rightOK = !isTamilWordChar(next)
		}
		if leftOK && rightOK {
			return true
		}
		offset = end
	}
}

func replaceTamilWord(s, oldWord, newWord string) string {
	var out strings.Builder
	offset := 0
	for {
		idx := strings.Index(s[offset:], oldWord)
		if idx < 0 {
			out.WriteString(s[offset:])
			return out.String()
		}
		start := offset + idx
		end := start + len(oldWord)
		leftOK := start == 0
		if !leftOK {
			prev, _ := utf8.DecodeLastRuneInString(s[:start])
			leftOK = !isTamilWordChar(prev)
		}
		rightOK := end == len(s)
		if !rightOK {
			next, _ := utf8.DecodeRuneInString(s[end:])
			rightOK = !isTamilWordChar(next)
		}
		if leftOK && rightOK {
			out.WriteString(s[offset:start])
			out.WriteString(newWord)
			offset = end
		} else {
			out.WriteString(s[offset:end])
			offset = end
		}
	}
}

var spokenStandaloneWords = [][2]string{
	{"இரண்டு", "ரெண்டு"},
	{"மூன்று", "மூணு"},
	{"நான்கு", "நாலு"},
	{"ஐந்து", "அஞ்சு"},
	{"மகள", "மகள்"},
}

var spokenTamilReplacements = [][2]string{
	{"தயவுசெய்து", "தயவுசெஞ்சு"},
	{"எப்போது", "எப்போ"},
	{"இல்லாமல்", "இல்லாம"},
	{"மருந்தகம்", "மெடிக்கல் ஷாப்"},
	{"பேருந்து", "பஸ்"},
	{"காவல் துறை", "போலீஸ்"},
	{"மிகவும்", "ரொம்ப"},
	{"தண்ணீர்", "தண்ணி"},
	{"நேற்று", "நேத்து"},
	{"அவன்க்காக", "அவனுக்காக"},
	{"அவன்காக", "அவனுக்காக"},
	{"அவனைக்காக", "அவனுக்காக"},
	{"என்கக்காக", "எனக்காக"},
	{"காம்மி", "கம்மி"},
	{"வலது", "ரைட்"},
	{"இடது", "லெஃப்ட்"},
	{"சிறிய", "சின்ன"},
	{"எவ்வளவு", "எவ்ளோ"},
	{"இருக்கிறதா", "இருக்கா"},
	{"இருக்கிறது", "இருக்கு"},
	{"இருக்கிறீர்களா", "இருக்கீங்களா"},
	{"பண்ணுகிறீர்களா", "பண்றீங்களா"},
	{"செய்கிறீர்களா", "பண்றீங்களா"},
	{"வருகிறதா", "வருதா"},
	{"போகிறதா", "போகுதா"},
	{"வேண்டுமா", "வேணுமா"},
	{"வேண்டும்", "வேணும்"},
	{"சொல்லுங்கள்", "சொல்லுங்க"},
	{"கொடுங்கள்", "கொடுங்க"},
	{"வாருங்கள்", "வாங்க"},
	{"இருங்கள்", "இருங்க"},
	{"பாருங்கள்", "பாருங்க"},
	{"அவருடைய", "அவரோட"},
	{"அவனுடைய", "அவனோட"},
	{"அவளுடைய", "அவளோட"},
	{"என்னுடைய", "என்னோட"},
	{"உன்னுடைய", "உன்னோட"},
	{"உங்களுடைய", "உங்களோட"},
	{"எங்களுடைய", "எங்களோட"},
}

// normalizeSpokenTamil applies safe Chennai spoken-Tamil script normalizations.
func normalizeSpokenTamil(ta string) string {
	core := strings.Trim(ta, " \t\n.?!,")
	for _, entry := range spokenStandaloneWords {
		if core == entry[0] {
			ta = strings.Replace(ta, entry[0], entry[1], 1)
			break
		}
	}

	for _, pair := range spokenTamilReplacements {
		if pair[0] == "சிறிய" {
			ta = replaceTamilWordFollowedBySpace(ta, "சிறிய", "சின்ன")
			continue
		}
		ta = replaceTamilWord(ta, pair[0], pair[1])
	}
	return ta
}

func replaceTamilWordFollowedBySpace(s, oldWord, newWord string) string {
	target := oldWord + " "
	var out strings.Builder
	offset := 0
	for {
		idx := strings.Index(s[offset:], target)
		if idx < 0 {
			out.WriteString(s[offset:])
			return out.String()
		}
		start := offset + idx
		end := start + len(oldWord)
		leftOK := start == 0
		if !leftOK {
			prev, _ := utf8.DecodeLastRuneInString(s[:start])
			leftOK = !isTamilWordChar(prev)
		}
		if leftOK {
			out.WriteString(s[offset:start])
			out.WriteString(newWord)
			out.WriteByte(' ')
			offset = end + 1
		} else {
			out.WriteString(s[offset:end+1])
			offset = end + 1
		}
	}
}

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
	for attempt := 0; attempt < 2; attempt++ {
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
		respBytes, readErr := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
		resp.Body.Close()
		if readErr != nil {
			return fmt.Errorf("sarvam read failed: %w", readErr)
		}
		if resp.StatusCode == http.StatusTooManyRequests && attempt == 0 {
			timer := time.NewTimer(400 * time.Millisecond)
			select {
			case <-timer.C:
				continue
			case <-ctx.Done():
				timer.Stop()
				return fmt.Errorf("sarvam returned 429: %w", ctx.Err())
			}
		}
		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			return fmt.Errorf("sarvam returned %d: %s", resp.StatusCode, strings.TrimSpace(string(respBytes)))
		}
		return json.Unmarshal(respBytes, out)
	}
	return fmt.Errorf("sarvam request exhausted retries")
}
