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
	if calls != 2 || res.Romanized != "Romba vekkaiyaa irukku" {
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

func TestBuildPromptsAddsSlashGuidance(t *testing.T) {
	_, userPrompt, retrySuffix := buildPrompts("Stop / Right here", "en-to-ta", "நிறுத்து / இங்கே நில்", "நிறுத்த / இங்கே")
	if !strings.Contains(userPrompt, "NO '/'") || !strings.Contains(retrySuffix, "NO '/'") {
		t.Fatalf("expected slash guidance in prompts, got user=%q retry=%q", userPrompt, retrySuffix)
	}
}

func TestPickFallbackDraftCleansSlashesParensAndBadDrafts(t *testing.T) {
	cases := []struct {
		name   string
		input  string
		draftA string
		draftB string
		want   string
	}{
		{"dedup slash", "No problem / It is okay", "பரவாயில்லை / பரவாயில்லை", "பரவாயில்லை / எந்தப் பிரச்சனையும் இல்லை", "பரவாயில்லை"},
		{"parens with slash", "Change (small coins/notes)", "சில்லறை (சிறிய நாணயங்கள்/நோட்டுகள்)", "மாற்றம் (சின்ன நாணயங்கள்/நோட்டுகள்)", "சில்லறை"},
		{"avoid rude go draft", "Goodbye / See you", "போ / போ", "வணக்கம் / சந்திப்போம்", "வணக்கம்"},
		{"avoid question on statement", "Want / Need", "வேணுமா / தேவையா", "ஆசை/தேவை", "ஆசை"},
		{"prefer clean non-slash draft", "Money / Cash", "பணம் / ரொக்கம்", "பணம்", "பணம்"},
		{"penalize literary siridhalavu", "A little / Some", "கொஞ்சம் / சில", "சிறிதளவு", "கொஞ்சம்"},
		{"penalize literary thaazhndha", "Less / Lower", "குறைவான / தாழ்வான", "தாழ்ந்த", "குறைவான"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := pickFallbackDraft(tc.input, "en-to-ta", tc.draftA, tc.draftB); got != tc.want {
				t.Fatalf("got %q, want %q", got, tc.want)
			}
		})
	}
}

func TestIsValidTranslationShortAndSemanticGuards(t *testing.T) {
	cases := []struct {
		name   string
		input  string
		dir    string
		draftA string
		draftB string
		out    parsedTranslation
		want   bool
	}{
		{"1-word vs slash draft", "Food / Meal", "en-to-ta", "உணவு / சாப்பாடு", "உணவு", parsedTranslation{"உணவு", "Unavu"}, true},
		{"1-word vs paren draft", "Hot (temperature)", "en-to-ta", "வெப்பம் (வெப்பநிலை)", "சூடான", parsedTranslation{"சூடான", "Soodaana"}, true},
		{"1-word money vs slash", "Money / Cash", "en-to-ta", "பணம் / ரொக்கம்", "பணம்", parsedTranslation{"பணம்", "Panam"}, true},
		{"1-word shop vs long slash", "Shop / Store", "en-to-ta", "கடை / விற்பனை நிலையம்", "கடைகள்", parsedTranslation{"கடை", "Kadai"}, true},
		{"true truncation vs 4+ word draft", "Please help me find the nearest station", "en-to-ta", "தயவுசெய்து அருகில் உள்ள ரயில் நிலையம் எங்கே என்று சொல்லுங்கள்", "", parsedTranslation{"உதவி", "Udhavi"}, false},
		{"loanword ticket allowed", "Ticket", "en-to-ta", "டிக்கெட்", "டிக்கெட்", parsedTranslation{"டிக்கெட்", "ticket"}, true},
		{"loanword doctor allowed", "Doctor", "en-to-ta", "மருத்துவர்", "மருத்துவர்", parsedTranslation{"டாக்டர்", "Doctor"}, true},
		{"statement turned question rejected", "his daughter", "en-to-ta", "அவருடைய மகள்", "", parsedTranslation{"அவருடைய மகளா?", "Avarudaiya magala?"}, false},
		{"statement with venumaa rejected", "Want / Need", "en-to-ta", "வேணுமா / தேவையா", "", parsedTranslation{"வேணுமா", "Venuma"}, false},
		{"real question allowed", "How much", "en-to-ta", "எவ்வளவு?", "", parsedTranslation{"எவ்வளவு?", "Evvalavu?"}, true},
		{"role reversal rejected", "Can you help me, please?", "en-to-ta", "", "", parsedTranslation{"உங்களுக்கு என்ன உதவி வேணும்னு சொல்லுங்க", "Ungalukku enna uthavi venumnu sollunga"}, false},
		{"wait for reversal rejected", "wait for him", "en-to-ta", "", "", parsedTranslation{"அவன காத்திருக்கட்டும்.", "Avanukka wait pannanum."}, false},
		{"accept open confusion rejected", "Do you accept Google Pay or QR?", "en-to-ta", "", "", parsedTranslation{"கூகிள் பே ஓபன் பண்ணலாமா அல்லது கியூஆர்-ஐ ஏற்கிறீங்களா?", "Google Pay open pannalaamaa alladhu QR-ai yerkireengalaa?"}, false},
		{"asterisk in romanized rejected", "Please give me a water bottle", "en-to-ta", "", "", parsedTranslation{"தயவுசெஞ்சு எனக்கு ஒரு வாட்டர் பாட்டில் கொடுங்க.", "Thayavu senju enakku oru water bottle kodu.*"}, false},
		{"spicy vs salt rejected", "காரம் ரொம்ப கம்மியா போடுங்க.", "ta-to-en", "", "", parsedTranslation{"Add very little salt.", "Karam romba kammiya podunga."}, false},
		{"salt allowed when uppu present", "உப்பு மற்றும் காரம் கம்மியா போடுங்க.", "ta-to-en", "", "", parsedTranslation{"Add less salt and spice.", "Uppu matrum karam kammiya podunga."}, true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := isValidTranslation(tc.input, tc.dir, tc.draftA, tc.draftB, tc.out); got != tc.want {
				t.Fatalf("got %v, want %v", got, tc.want)
			}
		})
	}
}

func TestNormalizeSpokenTamil(t *testing.T) {
	cases := []struct {
		ta     string
		wantTa string
	}{
		{"தயவுசெய்து இங்கே நிறுத்துங்க.", "தயவுசெஞ்சு இங்கே நிறுத்துங்க."},
		{"ஒரு நிமிடம், தயவுசெய்து.", "ஒரு நிமிடம், தயவுசெஞ்சு."},
		{"எப்போது", "எப்போ"},
		{"எப்போதும் நல்லா இருங்க", "எப்போதும் நல்லா இருங்க"},
		{"வெங்காயம் இல்லாமல்", "வெங்காயம் இல்லாம"},
		{"மருந்தகம் எங்க இருக்கு?", "மெடிக்கல் ஷாப் எங்க இருக்கு?"},
		{"பேருந்து ஸ்டாண்ட்", "பஸ் ஸ்டாண்ட்"},
		{"காவல் துறை", "போலீஸ்"},
		{"மிகவும் சூடா இருக்கு.", "ரொம்ப சூடா இருக்கு."},
		{"தண்ணீர்", "தண்ணி"},
		{"தண்ணீரை குடிங்க", "தண்ணீரை குடிங்க"},
		{"நேற்று", "நேத்து"},
		{"அவன்க்காக காத்திருங்க.", "அவனுக்காக காத்திருங்க."},
		{"அவன்காக காத்திருங்க.", "அவனுக்காக காத்திருங்க."},
		{"என்கக்காக காத்திருங்க.", "எனக்காக காத்திருங்க."},
		{"வலது பக்கம், இடது பக்கம்", "ரைட் பக்கம், லெஃப்ட் பக்கம்"},
		{"சிறிய நாணயங்கள்", "சின்ன நாணயங்கள்"},
		{"சிறியது", "சிறியது"},
		{"இரண்டு", "ரெண்டு"},
		{"மூன்று", "மூணு"},
		{"நான்கு", "நாலு"},
		{"ஐந்து", "அஞ்சு"},
		{"மகள", "மகள்"},
		{"மகள.", "மகள்."},
	}
	for _, tc := range cases {
		if gotTa := normalizeSpokenTamil(tc.ta); gotTa != tc.wantTa {
			t.Fatalf("normalizeSpokenTamil(%q) = %q, want %q", tc.ta, gotTa, tc.wantTa)
		}
	}
}

func TestSarvamTranslateOverridesRomanizedDeterministically(t *testing.T) {
	trSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(translateResp{TranslatedText: "Do not add onions."})
	}))
	defer trSrv.Close()

	chatSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Deliberately return bogus hallucinated romanized ("Vanakkam").
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{
				{"message": map[string]string{"content": `{"translated_text":"Do not add onions.","romanized":"Vanakkam"}`}},
			},
		})
	}))
	defer chatSrv.Close()

	client := NewSarvamClient("test-key")
	client.translateURL = trSrv.URL
	client.chatURL = chatSrv.URL

	res, err := client.Translate(context.Background(), "வெங்காயம் போட வேண்டாம்.", "ta-to-en")
	if err != nil {
		t.Fatalf("unexpected err: %v", err)
	}
	if res.Romanized != "Vengaayam poda vendaam." {
		t.Fatalf("expected deterministic transliteration, got %q", res.Romanized)
	}
}

func TestSarvamTranslateFallbackIncludesTransliteratedRomanized(t *testing.T) {
	trSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(translateResp{TranslatedText: "மகள்"})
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

	res, err := client.Translate(context.Background(), "daughter", "en-to-ta")
	if err != nil {
		t.Fatalf("unexpected err: %v", err)
	}
	if res.TranslatedText != "மகள்" || res.Romanized != "Magal" {
		t.Fatalf("expected (மகள், Magal), got (%q, %q)", res.TranslatedText, res.Romanized)
	}
}

func TestSarvamRequestOnceToleratesHallucinatedJSONKeys(t *testing.T) {
	payloads := []string{
		`{"translated_txt":"டிக்கெட்","romanized":"Ticket"}`,
		`{"translated":"இதுக்கு எவ்வளவு ஆகும்?","romanized_txt":"Idhukku evvalavu aagum?"}`,
		`{"translated_tamil":"மூத்த சகோதரி","romanized_text":"Mootha sagodhari"}`,
		`{"translated_text":"கறிவேப்பிலை","romanized_curry leaves":"Kariveppilai"}`,
	}
	idx := 0
	chatSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body := payloads[idx]
		idx++
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{
				{"message": map[string]string{"content": body}},
			},
		})
	}))
	defer chatSrv.Close()

	client := NewSarvamClient("test-key")
	client.chatURL = chatSrv.URL

	wantTa := []string{"டிக்கெட்", "இதுக்கு எவ்வளவு ஆகும்?", "மூத்த சகோதரி", "கறிவேப்பிலை"}
	wantRom := []string{"Ticket", "Idhukku evvalavu aagum?", "Mootha sagodhari", "Kariveppilai"}
	for i := range wantTa {
		parsed, err := client.requestOnce(context.Background(), "sys", "user", 0)
		if err != nil {
			t.Fatalf("case %d unexpected err: %v", i, err)
		}
		if parsed.TranslatedText != wantTa[i] || parsed.Romanized != wantRom[i] {
			t.Fatalf("case %d got (%q, %q), want (%q, %q)", i, parsed.TranslatedText, parsed.Romanized, wantTa[i], wantRom[i])
		}
	}
}

func TestSarvamPostJSONRetriesOnceOn429(t *testing.T) {
	calls := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		if calls == 1 {
			w.WriteHeader(http.StatusTooManyRequests)
			_, _ = w.Write([]byte("rate limited"))
			return
		}
		_ = json.NewEncoder(w).Encode(translateResp{TranslatedText: "வணக்கம்"})
	}))
	defer srv.Close()

	client := NewSarvamClient("test-key")
	var resp translateResp
	if err := client.postJSON(context.Background(), srv.URL, translateReq{Input: "hello"}, &resp); err != nil {
		t.Fatalf("expected 429 retry to succeed, got %v", err)
	}
	if calls != 2 || resp.TranslatedText != "வணக்கம்" {
		t.Fatalf("unexpected retry state: calls=%d resp=%+v", calls, resp)
	}
}

func TestSplitSentencesAndWrittenToSpoken(t *testing.T) {
	parts := splitSentences("does this bus go to the airport? Where should I get down?")
	if len(parts) != 2 || parts[0] != "does this bus go to the airport?" || parts[1] != "Where should I get down?" {
		t.Fatalf("unexpected splitSentences: %#v", parts)
	}
	single := splitSentences("Give me Rs. 100 please.")
	if len(single) != 1 {
		t.Fatalf("expected abbreviation not to split, got %#v", single)
	}
	if got := normalizeSpokenTamil("இதில் வேர்க்கடலை இருக்கிறதா? அவருடைய போன் நம்பர் சொல்லுங்கள்."); got != "இதில் வேர்க்கடலை இருக்கா? அவரோட போன் நம்பர் சொல்லுங்க." {
		t.Fatalf("unexpected written->spoken normalization: %q", got)
	}
}

func TestSarvamTranslateMultiSentenceJoinsResults(t *testing.T) {
	trSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req translateReq
		_ = json.NewDecoder(r.Body).Decode(&req)
		if strings.Contains(req.Input, "airport") {
			_ = json.NewEncoder(w).Encode(translateResp{TranslatedText: "இந்த பஸ் ஏர்போர்ட்டுக்கு போகுதா?"})
			return
		}
		_ = json.NewEncoder(w).Encode(translateResp{TranslatedText: "நான் எங்க இறங்கணும்?"})
	}))
	defer trSrv.Close()

	chatSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req chatReq
		_ = json.NewDecoder(r.Body).Decode(&req)
		if strings.Contains(req.Messages[1].Content, "airport") {
			_ = json.NewEncoder(w).Encode(map[string]any{
				"choices": []map[string]any{
					{"message": map[string]string{"content": `{"translated_text":"இந்த பஸ் ஏர்போர்ட்டுக்கு போகுதா?","romanized":"ignore"}`}},
				},
			})
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{
				{"message": map[string]string{"content": `{"translated_text":"நான் எங்க இறங்கணும்?","romanized":"ignore"}`}},
			},
		})
	}))
	defer chatSrv.Close()

	client := NewSarvamClient("test-key")
	client.translateURL = trSrv.URL
	client.chatURL = chatSrv.URL

	res, err := client.Translate(context.Background(), "does this bus go to the airport? Where should I get down?", "en-to-ta")
	if err != nil {
		t.Fatalf("multi-sentence translate failed: %v", err)
	}
	if !strings.Contains(res.TranslatedText, "எங்க இறங்கணும்?") {
		t.Fatalf("expected 'எங்க' in second sentence, got %+v", res)
	}
	if !strings.Contains(res.Romanized, "airport-ukku") || !strings.Contains(res.Romanized, "enga") {
		t.Fatalf("unexpected romanized output: %q", res.Romanized)
	}
}
