<div align="center">

# Everyday Tamil

**Know enough Tamil to get by.**
A fast, mobile-first web app for non-Tamil speakers living in Tamil Nadu to pick up the **50 most useful spoken Tamil words** and **50 everyday phrases** — with native-sounding audio, offline support, and zero login.

[![React](https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![React Router](https://img.shields.io/badge/React_Router-7-CA4245?style=for-the-badge&logo=reactrouter&logoColor=white)](https://reactrouter.com/)
[![Go](https://img.shields.io/badge/Go-1.26-00ADD8?style=for-the-badge&logo=go&logoColor=white)](https://go.dev/)
[![Gin](https://img.shields.io/badge/Gin-Web_Framework-008ECF?style=for-the-badge&logo=gin&logoColor=white)](https://gin-gonic.com/)
[![PostgreSQL](https://img.shields.io/badge/Neon_Postgres-18-00E599?style=for-the-badge&logo=postgresql&logoColor=white)](https://neon.com/)
[![Redis](https://img.shields.io/badge/Redis-7-DC382D?style=for-the-badge&logo=redis&logoColor=white)](https://redis.io/)
[![Nginx](https://img.shields.io/badge/Nginx-1.27-009639?style=for-the-badge&logo=nginx&logoColor=white)](https://nginx.org/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)

</div>

---

## Screenshots

### Landing Page (`/`)
![Everyday Tamil Landing Page](docs/screenshots/landing-desktop.png)

### Learn Page — 50 Words & 50 Phrases (`/learn`)
| 50 Words (Desktop) | 50 Phrases (Desktop) |
| :---: | :---: |
| ![50 Words Table](docs/screenshots/learn-words-desktop.png) | ![50 Phrases Table](docs/screenshots/learn-phrases-desktop.png) |

### Mobile-First Card Layout (`375px` — Zero Horizontal Scroll)
<p align="center">
  <img src="docs/screenshots/learn-mobile.png" alt="Everyday Tamil Mobile View" width="340" />
</p>

---

## Features

- **50 Words & 50 Phrases**: Practical, everyday spoken Tamil (never formal literary Tamil) organized across 8 real-life categories (`greetings`, `food`, `travel`, `shopping`, `numbers`, `emergency`, `daily-life`, `time`).
- **Normal (`1x`) & Slow (`0.75x`) Audio Playback**: Single-active-audio player with clear `loading`, `playing`, and `error` states, keyboard support, and `aria-label` accessibility.
- **Offline Ready (`~2 MB`)**: One-click **Save Audio Offline** pre-caches all 150 pre-generated MP3s into browser Cache Storage alongside the Service Worker (`public/sw.js`) for dead zones, buses, and autos.
- **Show Local Mode**: Tap **Show** on any entry to open a high-contrast, full-screen Tamil card you can show directly to an auto driver or shopkeeper.
- **Local Pins & Instant Search**: Star favorite survival phrases (`localStorage`) to keep them at the top and filter instantly across English, romanized Tamil, and Tamil script.
- **In-App Pronunciation Guide & `+ Suggest`**: Built-in **How to read** guide plus a **+ Suggest** form (`POST /api/v1/suggestions`) backed by Neon Postgres so users can submit missing words or phrases.

---

## Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS v4, React Router 7 | Responsive UI, URL-synced tabs, Service Worker offline cache, `Noto Sans Tamil` typography |
| **Backend** | Go, Gin, `pgx/v5`, `sqlc`, `golang-migrate`, `slog` | Layered `handler → service → repository` API, validation, timeouts, graceful shutdown |
| **Database** | Neon Postgres | Primary relational store (`categories`, `words`, `phrases`, `suggestions`) |
| **Cache & Rate Limit** | Redis | Cache-aside list responses with Postgres fallback + per-IP rate limiting |
| **Audio TTS** | Sarvam AI Bulbul (`bulbul:v4-flash`, `ta-IN`, `thenmozhi_ta_customer`) | Offline MP3 generation with SHA-256 `text\|speaker\|model` skip manifest |
| **Infra** | Docker (multi-stage builds), Docker Compose, Nginx (`gzip_static`) | Pre-compressed static serving, reverse proxy, healthchecks |

---

## Spoken Tamil & Romanization Scheme

All entries use **everyday spoken Tamil** (colloquial Tamil Nadu speech, polite `neenga` / `-nga` endings, and natural English loanwords like *bus*, *ticket*, *auto*, *bill*, *change*, *Google Pay*).

- **Vowels**: short `a, i, u, e, o` vs long `aa, ee, oo, ae, ai, au`
- **Consonants**:
  - `th`: soft dental *t/th* (`thanni`, `theriyum`)
  - `t` / `d`: retroflex *t/d* (`saapteengalaa`, `saappadu`)
  - `zh` (easier: `l`): Tamil retroflex *ழ*; non-Tamil speakers can say it as a soft `l` (e.g. `pazham` → `palam`, `vazhthukal` → `valthukal`, `vazhi` → `vali`)
  - `ng` / `ny`: nasal *ங்* / *ஞ்* (`vaanga`, `konjam`)
- **Pronunciation guide**: Hyphenated syllables with **CAPS** marking the stressed syllable (e.g. `THAN-nee`, `va-NAK-kam`, `saap-TEEN-ga-laa?`).
- **Verification flag**: All seed entries carry `"verified": false` pending native-speaker review.

---

## Project Structure

```text
.
├── backend/
│   ├── cmd/api/            # HTTP server, Redis cache warming & graceful shutdown
│   ├── cmd/seed/           # Offline JSON upsert + Sarvam TTS MP3 generator + Redis flush
│   ├── internal/           # config, db (sqlc), repository, service, handler, cache, tts
│   ├── migrations/         # golang-migrate SQL migrations
│   └── static/audio/       # 150 pre-generated MP3s + SHA-256 manifest.json
├── frontend/
│   ├── public/             # sw.js (offline Service Worker) & favicon.svg
│   └── src/                # api, components, hooks, pages (LandingPage, LearnPage)
├── seed/                   # words.json (50) and phrases.json (50)
├── docs/screenshots/       # Desktop & mobile UI screenshots
├── docker-compose.yml      # redis, backend, and frontend containers
├── .env.example
└── LOGGER.md
```

---

## API Endpoints

- `GET /api/v1/categories` — List all categories (Redis cached)
- `GET /api/v1/words?category=&q=` — List/filter words (Redis cached)
- `GET /api/v1/phrases?category=&q=` — List/filter phrases (Redis cached)
- `POST /api/v1/suggestions` — Submit a missing word or phrase (`kind`, `english`, optional `tamil`, `note`)
- `GET /audio/:file` — Static MP3 assets (`Cache-Control: public, max-age=31536000, immutable`)
- `GET /healthz` — Postgres + Redis healthcheck

---

## Quick Start

### 1. Configure Environment
```bash
cp .env.example .env
```
Set `DATABASE_URL` (pooled Neon URL), `DATABASE_URL_UNPOOLED` (direct Neon URL for migrations), and `SARVAM_API_KEY` (only needed when running `cmd/seed` to generate new or updated MP3s).

### 2. Run with Docker Compose (Recommended)
Starts Redis, the Go API backend, and Nginx hosting the pre-compressed React frontend:
```bash
docker compose up --build -d
```
- **App**: http://localhost:3000
- **API Healthcheck**: http://localhost:8080/healthz

### 3. Local Development (Without Docker for App)
1. **Run migrations** (against `DATABASE_URL_UNPOOLED`):
   ```bash
   migrate -path backend/migrations -database "$DATABASE_URL_UNPOOLED" up
   ```
2. **Seed database & generate audio**:
   ```bash
   cd backend
   go run ./cmd/seed
   ```
   Pass `--skip-audio` to upsert database rows without calling Sarvam TTS.
3. **Start Go API & Vite dev server**:
   ```bash
   # Terminal 1
   cd backend && go run ./cmd/api

   # Terminal 2
   cd frontend && npm install && npm run dev
   ```
   Open http://localhost:5173.

---

## Tests

```bash
# Backend (handlers, Redis cache-aside/fallback/rate-limiting, seed & TTS hash skip)
cd backend && go test -v ./... && go vet ./...

# Frontend (TypeScript check, audio player, offline cache, pins, suggestion client, landing render)
cd frontend && npx tsc --noEmit && npm test && npm run build
```

---

<div align="center">
Built by <a href="mailto:roysaunok@gmail.com">roysaunok@gmail.com</a>
</div>
