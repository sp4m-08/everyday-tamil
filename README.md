# Everyday Tamil

A mobile-first web app for non-Tamil speakers living in Tamil Nadu to pick up the 50 most useful everyday spoken Tamil words and 50 everyday phrases, complete with native-sounding audio.

## Stack
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, React Router 7 (`Noto Sans Tamil` + `Inter`)
- **Backend**: Go, Gin, pgx/v5, sqlc, golang-migrate, structured `slog`
- **Database**: Neon Postgres (configured via `DATABASE_URL`)
- **Cache & Rate Limiting**: Redis (cache-aside with automatic Postgres fallback if Redis is unavailable, plus per-IP rate limiting)
- **Audio**: Offline MP3 generation via Sarvam AI Bulbul TTS (`bulbul:v4-flash`, `ta-IN`, `thenmozhi_ta_customer`)

## Project Structure
```text
.
├── backend/
│   ├── cmd/api/            # HTTP server + graceful shutdown
│   ├── cmd/seed/           # Offline JSON upsert + Sarvam TTS MP3 generator + Redis flush
│   ├── internal/           # config, db (sqlc), repository, service, handler, cache, tts
│   ├── migrations/         # golang-migrate SQL schema
│   └── static/audio/       # Generated MP3s + SHA-256 manifest.json
├── frontend/               # React + Vite + Tailwind app (/ and /learn)
├── seed/                   # words.json (50) and phrases.json (50), all verified: false
├── docker-compose.yml
├── .env.example
└── LOGGER.md
```

## Spoken Tamil & Romanization Scheme
All entries use **everyday spoken Tamil** (colloquial Tamil Nadu usage, polite `neenga` / `-nga` forms, and natural English loanwords such as *bus*, *ticket*, *auto*, *bill*, *change*). Literary/written forms are avoided.

Consistent romanization rules used across `seed/words.json` and `seed/phrases.json`:
- **Vowels**: short `a, i, u, e, o` vs long `aa, ee, oo, ae, ai, au`
- **Consonants**:
  - `th`: soft dental *t/th* (e.g. `thanni`, `theriyum`)
  - `t` / `d`: retroflex *t/d* (e.g. `saapteengalaa`, `saappadu`)
  - `zh`: Tamil retroflex *ழ* (e.g. `maampazham`, `pazham`)
  - `ng` / `ny`: nasal *ங்* / *ஞ்* (e.g. `vaanga`, `konjam`)
- **Pronunciation guide**: Hyphenated syllables with **CAPS** marking the stressed syllable (e.g., `THAN-nee`, `va-NAK-kam`, `saap-TEEN-ga-laa?`).
- **Verification flag**: Every entry ships with `"verified": false` pending native-speaker review.

## Environment Setup
1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Set `DATABASE_URL` (pooled Neon URL for runtime), `DATABASE_URL_UNPOOLED` (direct Neon URL for migrations), and `SARVAM_API_KEY` (only needed when running `cmd/seed` to generate new/changed MP3s).

## Running with Docker Compose (Recommended)
Runs Redis, the Go API backend, and the Nginx-hosted React frontend (connecting to your Neon database via `DATABASE_URL` in `.env`):

```bash
docker compose up --build
```
- Frontend: http://localhost:3000
- Backend API / Healthcheck: http://localhost:8080/healthz

## Local Development (Without Docker for App)
1. **Run database migrations** (using `DATABASE_URL_UNPOOLED`):
   ```bash
   migrate -path backend/migrations -database "$DATABASE_URL_UNPOOLED" up
   ```
2. **Seed database & generate audio**:
   ```bash
   cd backend
   go run ./cmd/seed
   ```
   - `cmd/seed` sends **Tamil script only** (never romanized text) to Sarvam AI `https://api.sarvam.ai/text-to-speech` (`model: "bulbul:v4-flash"`, `language_code: "ta-IN"`, `output_audio_codec: "mp3"`).
   - It hashes `text|speaker|model` in `backend/static/audio/manifest.json` and skips unchanged files. Pass `--skip-audio` to upsert rows without calling TTS.
3. **Start the Go API**:
   ```bash
   cd backend
   go run ./cmd/api
   ```
4. **Start the React frontend**:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Open http://localhost:5173.

## Tests
- **Backend** (handlers, Redis cache-aside/fallback/rate-limiting, seed & TTS hash skip):
  ```bash
  cd backend
  go test -v ./...
  ```
- **Frontend** (TypeScript check, audio player hook + API client tests, Vite production build):
  ```bash
  cd frontend
  npx tsc --noEmit
  npm test
  npm run build
  ```
