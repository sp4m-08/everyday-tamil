package tts

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

const defaultEndpoint = "https://api.sarvam.ai/text-to-speech"

// Synthesizer generates MP3 bytes for Tamil script input.
type Synthesizer interface {
	Synthesize(ctx context.Context, tamilText string) ([]byte, error)
	Model() string
	Speaker() string
}

type SarvamClient struct {
	apiKey     string
	model      string
	speaker    string
	pace       float64
	endpoint   string
	httpClient *http.Client
}

func NewSarvamClient(apiKey, model, speaker string, pace float64) *SarvamClient {
	if pace <= 0 {
		pace = 1.0
	}
	return &SarvamClient{
		apiKey:   apiKey,
		model:    model,
		speaker:  speaker,
		pace:     pace,
		endpoint: defaultEndpoint,
		httpClient: &http.Client{
			Timeout: 30 * time.Second,
		},
	}
}

func (c *SarvamClient) Model() string   { return c.model }
func (c *SarvamClient) Speaker() string { return c.speaker }

type sarvamRequest struct {
	Text             string  `json:"text"`
	LanguageCode     string  `json:"language_code"`
	Model            string  `json:"model"`
	Speaker          string  `json:"speaker"`
	Pace             float64 `json:"pace"`
	OutputAudioCodec string  `json:"output_audio_codec"`
}

type sarvamResponse struct {
	RequestID string   `json:"request_id"`
	Audios    []string `json:"audios"`
}

func (c *SarvamClient) Synthesize(ctx context.Context, tamilText string) ([]byte, error) {
	if c.apiKey == "" {
		return nil, fmt.Errorf("SARVAM_API_KEY is not set")
	}
	body, err := json.Marshal(sarvamRequest{
		Text:             tamilText,
		LanguageCode:     "ta-IN",
		Model:            c.model,
		Speaker:          c.speaker,
		Pace:             c.pace,
		OutputAudioCodec: "mp3",
	})
	if err != nil {
		return nil, err
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.endpoint, bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("api-subscription-key", c.apiKey)
	req.Header.Set("Content-Type", "application/json")

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("sarvam request failed: %w", err)
	}
	defer resp.Body.Close()

	respBytes, err := io.ReadAll(io.LimitReader(resp.Body, 10<<20))
	if err != nil {
		return nil, err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("sarvam status %d: %s", resp.StatusCode, strings.TrimSpace(string(respBytes)))
	}

	var parsed sarvamResponse
	if err := json.Unmarshal(respBytes, &parsed); err != nil {
		return nil, fmt.Errorf("decode sarvam response: %w", err)
	}
	if len(parsed.Audios) == 0 {
		return nil, fmt.Errorf("sarvam returned empty audios array")
	}

	audioBytes, err := base64.StdEncoding.DecodeString(strings.Join(parsed.Audios, ""))
	if err != nil {
		return nil, fmt.Errorf("decode base64 audio: %w", err)
	}
	return audioBytes, nil
}

// ContentHash hashes the Tamil text, speaker voice, and model ID to detect changes.
func ContentHash(tamilText, speaker, model string) string {
	sum := sha256.Sum256([]byte(tamilText + "|" + speaker + "|" + model))
	return hex.EncodeToString(sum[:])
}

// Manifest tracks generated audio hashes by filename so unchanged entries are skipped.
type Manifest struct {
	path    string
	Entries map[string]string `json:"entries"`
}

func LoadManifest(audioDir string) (*Manifest, error) {
	m := &Manifest{
		path:    filepath.Join(audioDir, "manifest.json"),
		Entries: map[string]string{},
	}
	data, err := os.ReadFile(m.path)
	if os.IsNotExist(err) {
		return m, nil
	}
	if err != nil {
		return nil, err
	}
	if len(bytes.TrimSpace(data)) == 0 {
		return m, nil
	}
	if err := json.Unmarshal(data, &m.Entries); err != nil {
		return nil, err
	}
	return m, nil
}

func (m *Manifest) Save() error {
	if err := os.MkdirAll(filepath.Dir(m.path), 0o755); err != nil {
		return err
	}
	data, err := json.MarshalIndent(m.Entries, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(m.path, data, 0o644)
}

// EnsureAudio generates filename in audioDir only when the hash changed or the file is missing.
// Returns generated=true if synthesis ran, false if skipped from cache.
func EnsureAudio(ctx context.Context, synth Synthesizer, manifest *Manifest, audioDir, filename, tamilText string) (bool, error) {
	target := filepath.Join(audioDir, filename)
	hash := ContentHash(tamilText, synth.Speaker(), synth.Model())
	if prev, ok := manifest.Entries[filename]; ok && prev == hash {
		if info, err := os.Stat(target); err == nil && info.Size() > 0 {
			return false, nil
		}
	}

	if err := os.MkdirAll(audioDir, 0o755); err != nil {
		return false, err
	}
	audioBytes, err := synth.Synthesize(ctx, tamilText)
	if err != nil {
		return false, err
	}
	if err := os.WriteFile(target, audioBytes, 0o644); err != nil {
		return false, err
	}
	manifest.Entries[filename] = hash
	return true, nil
}
