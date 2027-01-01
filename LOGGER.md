# Project Change Log — Everyday Tamil

Chronological summary of milestones and changes made throughout the project.

## 2026-12-26 — Project Initialization & Neon Setup
- Initialized git repository with `.gitignore` protecting `.env`, `.env.*`, and `.neon`.
- Linked Neon project `everyday-tamil` (`bitter-bread-35649336`, `production` branch) and pulled connection strings into `.env.local`.
- Created `.env.example` with Postgres (pooled/unpooled), Redis, Sarvam AI TTS, server, and frontend configuration placeholders.
- Extracted Family (`family.co`) color tokens and motion curves (`#FFFFFF`, `#FBFAF9`, `#F6F4EF`, `#343433`, `#3784F4`, `#44C67F`, `#FF5310`, `word-in`, spring easing) as the visual foundation.

## 2026-12-26 — Step 1: Database Schema & sqlc
- Added `backend/migrations/000001_init_schema.up.sql` and `down.sql` defining `categories`, `words`, and `phrases` tables with foreign keys, unique `position` constraints for idempotent upserts, and category indexes.
- Added `backend/sqlc.yaml` and `backend/internal/db/queries.sql` for `pgx/v5` typed queries (`ListCategories`, `ListWords`, `ListPhrases`, `UpsertCategory`, `UpsertWord`, `UpsertPhrase`).
- Verified `sqlc generate` and `golang-migrate` `up -> down -> up` migrations against Neon Postgres.

## 2026-12-26 — Step 2: Seed CLI & 5 Sample Entries
- Created `seed/words.json` and `seed/phrases.json` with 5 spoken-Tamil sample entries each (`"verified": false`, polite *neenga* register, consistent romanization).
- Implemented `backend/internal/tts/sarvam.go` (Sarvam AI Bulbul `ta-IN` MP3 client + SHA-256 `text|speaker|model` manifest skip logic) and `backend/internal/cache/redis.go` (Redis cache-aside, list-prefix flush, IP rate limiter, Postgres fallback).
- Implemented `backend/cmd/seed/main.go` and `backend/cmd/seed/main_test.go`; verified `go test ./...` passes and seeded 5 sample categories, words, and phrases into Neon.


## 2026-12-26 — Step 3: Go API Layer, Redis Cache & Rate Limiting
- Added `backend/internal/repository/repository.go` (`PostgresRepository` wrapping `sqlc` queries and pool ping).
- Added `backend/internal/service/service.go` (input validation + Redis cache-aside with Postgres fallback).
- Added `backend/internal/handler/handler.go` (Gin router, `slog` request logging, CORS from env, 10s request timeouts, Redis IP rate limiting, `/healthz`, `/api/v1/categories|words|phrases`, static `/audio` with 1-year immutable `Cache-Control`).
- Added `backend/cmd/api/main.go` (server timeouts and `SIGINT`/`SIGTERM` graceful shutdown).
- Added unit tests in `backend/internal/cache/redis_test.go` and `backend/internal/handler/handler_test.go`; all tests and `go vet ./...` passed.

## 2026-12-26 — Step 4: React Frontend (Family Design System + Kolam Accent)
- Created `frontend/` with Vite + React 19 + TypeScript + Tailwind CSS v4 + React Router 7.
- Applied Family (`family.co`) palette tokens, `Inter` + `Noto Sans Tamil` typography, staggered `word-in` hero animation, springy panels, pill hover/press feedback, and subtle `KolamAccent` SVG motif.
- Implemented `/` (`LandingPage.tsx`) with 1-viewport layout, `"Vanakkam"` sample audio (`/audio/word-1.mp3`), and `"50 Most Important"` CTA.
- Implemented `/learn` (`LearnPage.tsx`) with URL-synced tabs (`?tab=words|phrases`), debounced search, category pills, `1x`/`0.75x` playback speed, single-active-audio player (`useAudioPlayer.ts`), accessible `AudioButton`, and mobile card layout with zero horizontal scroll.
- Verified `npx tsc --noEmit`, `npm test` (3 tests passed), and `npm run build` all pass cleanly.

## 2026-12-26 — Step 5: Sarvam AI Bulbul TTS Audio Pipeline
- Verified live Sarvam AI `bulbul:v4-flash` (`ta-IN`, `output_audio_codec: "mp3"`) using native Tamil speaker `thenmozhi_ta_customer`.
- Updated default `SARVAM_TTS_SPEAKER` in `backend/internal/config/config.go` and `.env.example` to `thenmozhi_ta_customer`.
- Ran `go run ./cmd/seed` twice: first run generated 15 MP3 files (`word-1..5`, `example-1..5`, `phrase-1..5`) + `manifest.json`; second run verified `audio_generated: 0, audio_skipped: 15` via SHA-256 hash skip.

## 2026-12-26 — Step 6: Full 50 Words + 50 Phrases & Audio Generation
- Expanded `seed/words.json` to 50 everyday spoken Tamil words and `seed/phrases.json` to 50 everyday spoken Tamil phrases across 8 categories (`greetings`, `food`, `travel`, `shopping`, `numbers`, `emergency`, `daily-life`, `time`), all marked `"verified": false`.
- Ran `go run ./cmd/seed`: upserted 8 categories, 50 words, and 50 phrases to Neon Postgres, skipped the 15 existing MP3s, and generated 135 new MP3s via Sarvam AI Bulbul (`150` MP3s total in `backend/static/audio/`).

## 2026-12-26 — Step 7: Docker Compose, Documentation & End-to-End Verification
- Added multi-stage `backend/Dockerfile`, `frontend/Dockerfile`, `frontend/nginx.conf`, `.dockerignore` files, `docker-compose.yml` (`redis`, `backend`, `frontend`), and comprehensive `README.md` (including the spoken-Tamil romanization scheme).
- Verified `docker compose up --build -d` starts all 3 containers cleanly and passes live checks on `/healthz`, `/api/v1/categories` (8), `/api/v1/words` (50), `/api/v1/phrases` (50), filtered queries, `/audio/word-1.mp3` (`Cache-Control: public, max-age=31536000, immutable`), `/learn` SPA routing, and Redis cache key population (`et:*`).

## 2026-12-26 — GitHub Remote Connected
- Added `origin` remote `https://github.com/sp4m-08/everyday-tamil.git` and pushed branch `main`.

## 2026-12-26 — UI Redesign: Playful Brand Scroll Template
- Redesigned `frontend/` to match the Playful Brand Scroll Landing Page (`@kedhareswer/templates/playful-brand-scroll-landing-page`) palette (`#c9f227` lime, `#1f9e3c` grass, `#0d4f20` forest ink, `#fffaf0` paper, `#ffc6a0` peach, `#ffd51f` yellow, `#ff6fb0` pink, `#ff7a1a` orange, `#56c6ff` sky), fonts (`Bricolage Grotesque`, `Anton`, `Caveat`, `Inter`, `Noto Sans Tamil`), torn tape/scalloped badge/daisy accents, and GSAP squash-and-stretch letter/card animations.
- Kept all Everyday Tamil features, routes (`/` and `/learn`), single-active-audio player, URL tab sync, search, category pills, and responsive mobile cards intact.
- Verified `npx tsc --noEmit`, `npm test` (4 tests passed), and `npm run build` cleanly.

## 2026-12-26 — Chrome Browser Verification & Polish
- Verified `/` and `/learn` live in Google Chrome (desktop & `375x812` mobile): confirmed Playful Brand Scroll layout, GSAP entrance, `"Vanakkam"` and word/phrase audio playback (`206`), `?tab=phrases` URL sync, search & category filters, `Slow 0.75x` toggle, and zero horizontal scrolling on mobile.
- Added `frontend/public/favicon.svg` + icon link in `frontend/index.html` (eliminating `/favicon.ico` 404) and `id="tamil-search" name="q"` on the search input in `LearnPage.tsx`.

## 2026-12-26 — Landing Page Footer
- Added a compact, high-contrast playful `<footer>` landmark to `frontend/src/pages/LandingPage.tsx` sitting cleanly over the green hill with `50 Words` and `50 Phrases` quick-link pill buttons while keeping the landing page 1-viewport friendly.

## 2026-12-26 — Typography Hierarchy Reversal (English/Pronunciation Primary)
- Reversed text emphasis across `LandingPage.tsx` and `LearnPage.tsx` (desktop tables and mobile cards) so English meanings, romanization, and English-letter syllable pronunciation are bolded and highlighted in high-contrast pills, while Tamil script sits below as smaller, lighter supporting text for non-Tamil speakers.

## 2026-12-26 — Developer Contact Footer
- Added developer credit (`mailto:roysaunok@gmail.com`) in the footer of both `LandingPage.tsx` and `LearnPage.tsx`.

## 2026-12-26 — Low-Latency Performance Optimization
- Lazy-loaded `/learn` route via `React.lazy` + `Suspense`, replaced runtime GSAP animations with zero-JS CSS keyframes (`pt-letter-in`, `pt-pop-in`), and prefetched `/learn` + vocabulary JSON on idle from `/`.
- Trimmed Google Fonts to required weights (`Bricolage Grotesque`, `Caveat`, `Inter`, `Noto Sans Tamil`) and loaded them non-blocking (`media="print" onload`).
- Added in-memory + `localStorage` stale-while-revalidate caching (`fetchAllVocabulary` / `getCachedVocabulary`) in `src/api/client.ts` and instant client-side filtering in `LearnPage.tsx` (eliminating per-keystroke/per-category/per-tab loading delays).
- Enabled `gzip` compression in `frontend/nginx.conf` and added `Cache-Control: public, max-age=300, stale-while-revalidate=600` to `/api/v1/*` responses in `backend/internal/handler/handler.go`.

## 2026-12-26 — Full-Stack Caching, Pre-Compression & Offline Service Worker
- Uninstalled unused `gsap` and `@gsap/react` from `frontend/package.json`.
- Split `react-vendor` into an immutable manual chunk (`es2022` build target) in `frontend/vite.config.ts`.
- Added production offline-first Service Worker (`frontend/public/sw.js` registered in `main.tsx`) caching `/assets/*` and `/audio/*.mp3` cache-first and `/api/v1/*` + navigation routes stale-while-revalidate.
- Added `gzip -9` build-time pre-compression in `frontend/Dockerfile` with `gzip_static on` and HTML `Cache-Control` in `frontend/nginx.conf`.
- Added `Service.WarmCache` on backend startup (`backend/cmd/api/main.go`) so Redis serves the very first request with zero Neon cold-query latency.

## 2026-12-26 — Street-Utility Features on /learn
- Added `"Save Audio Offline (~2 MB)"` (`useOfflineAudio.ts`) pre-caching all 150 MP3s into Cache Storage (`everyday-tamil-v1`, shared with `public/sw.js`) with live progress and `Offline Ready` state.
- Added `"Show"` Tap-to-Enlarge full-screen card (`ShowLocalModal` in `LearnModals.tsx`) displaying large Tamil script for locals alongside English meaning, pronunciation, example sentence, and audio playback.
- Added `localStorage`-persisted Pin/Favorite stars (`usePinnedItems.ts`) floating pinned items to the top and adding a `Pinned (N)` filter pill.
- Added 1-tap `"How to read"` Pronunciation Guide modal (`PronunciationGuideModal` in `LearnModals.tsx`) documenting the spoken-Tamil romanization rules inside `/learn`.

## 2026-12-26 — User Word/Phrase Suggestion Submission
- Added migration `000002_create_suggestions` (`suggestions` table on Neon Postgres) and `CreateSuggestion` `sqlc` query.
- Added `POST /api/v1/suggestions` across `repository`, `service` (input validation), `handler` (Redis IP rate limiting + 4 KB max body + CORS `POST`), and `TestCreateSuggestion`.
- Added `+ Suggest` button in the top-right bar of `/learn` opening `SuggestModal` (`LearnModals.tsx`) with Word/Phrase toggle, validation, and confirmation state.

## 2026-12-26 — Landing Hero Copy Update
- Updated `LandingPage.tsx` kicker to `"New to Tamil Nadu? [badge] Don't sweat it."` and main display headline to `"NEED TO KNOW / ENOUGH TAMIL / TO GET BY?"`, tuned to fit cleanly in one viewport.

## 2026-12-26 — Split Landing CTA into Important Words & Important Phrases
- Replaced the single `"50 Most Important"` button on `LandingPage.tsx` with two direct CTA buttons: `"Important Words"` (`/learn?tab=words`) and `"Important Phrases"` (`/learn?tab=phrases`).

## 2026-12-26 — Landing CTA Layout & SW Navigation Polish
- Widened the landing CTA row (`max-w-4xl`) and prevented wrapping on `va-NAK-kam` and both CTA buttons (`Important Words` / `Important Phrases`) so the desktop landing page fits cleanly inside one viewport.
- Switched Service Worker (`public/sw.js` `everyday-tamil-v2`) navigation requests to network-first with offline cache fallback so fresh deployments render immediately without a hard reload.

## 2026-12-26 — Landing Headline Statement Copy
- Updated `LandingPage.tsx` display headline from a question to the two-line statement `"KNOW ENOUGH / TAMIL TO GET BY"`.

## 2026-12-26 — Remove TA-IN Jargon
- Replaced `TA-IN` with `TAMIL` (`SPOKEN TAMIL`) in `LandingPage.tsx` and removed `· TA-IN` from `LearnPage.tsx`.

## 2026-12-26 — Polished README with Tech Stack Badges & Screenshots
- Captured current desktop and mobile (`375x812`) screenshots into `docs/screenshots/` (`landing-desktop.png`, `learn-words-desktop.png`, `learn-phrases-desktop.png`, `learn-mobile.png`).
- Rewrote `README.md` with Shields.io tech stack badges, embedded screenshot gallery, architecture table, API endpoints, romanization guide, and setup/test commands.

## 2026-12-26 — Full Technical SEO Setup
- Added `frontend/public/robots.txt`, `frontend/public/sitemap.xml`, and compressed `frontend/public/og-image.jpg` (1200x630).
- Updated `frontend/index.html` with canonical link, keywords, Open Graph & Twitter Card tags, and JSON-LD structured data (`WebSite`, `LearningResource`, `FAQPage`).
- Added `usePageMeta.ts` for dynamic route/tab `<title>`, meta description, and canonical updates on `/` and `/learn`.
- Added build-time `frontend/scripts/prerender-seo.mjs` generating route-specific `/learn/index.html` and crawlable `<noscript>` content; updated `frontend/nginx.conf` to serve `/robots.txt`, `/sitemap.xml`, `/og-image.jpg`, and `/learn/index.html`.

## 2026-12-26 — Split-Origin Production Deployment Readiness
- Updated `LandingPage.tsx` and `useOfflineAudio.ts` to route `/audio/*.mp3` through `resolveApiUrl` (respecting `VITE_API_BASE_URL`), and updated `public/sw.js` to also cache `api.<host>` audio/API requests for split Cloudflare Pages + backend subdomain deploys.

## 2026-12-26 — Easier `-l` Fallback Pronunciation for `zh`
- Added easier `-l` pronunciation alternatives alongside `zh` entries in `seed/words.json`, `seed/phrases.json`, `PronunciationGuideModal` (`LearnModals.tsx`), and `README.md` (e.g., `pazham` → `palam`, `vazhthukal` → `valthukal`, `VA-zhi (or VA-li)`, `tha-MIZH (tha-MIL)`).
- Re-seeded Neon via `cmd/seed` (skipping unchanged MP3s) and flushed Redis cache.

## 2026-12-26 — Replace Mango Example with Fruit (pazham)
- Updated word #4 (`How much`) in `seed/words.json` from `மாம்பழம்` / *mango* to `பழம்` / `pazham (palam)` / *fruit*, regenerated `example-4.mp3` via Sarvam TTS (`audio_generated: 1, audio_skipped: 149`), flushed Redis, and rebuilt Docker backend.

## 2026-12-26 — Cloudflare Workers Static Assets Config
- Added root `wrangler.jsonc` pointing `assets.directory` to `./frontend/dist` with `single-page-application` fallback so Cloudflare Workers Builds deploys directly from the repo root.

## 2026-12-26 — Backend Keep-Warm GitHub Action
- Added `.github/workflows/keep-warm.yml` running every 10 minutes (plus manual `workflow_dispatch`) to ping `https://everyday-tamil.onrender.com/healthz` and keep the Render Free instance warm.

## 2026-12-26 — Service Worker Network-Error Response Fix
- Fixed `frontend/public/sw.js` (`everyday-tamil-v3`, synced with `useOfflineAudio.ts`) to return `Response.error()` instead of `undefined` when uncached API or navigation fetches fail offline/DNS-error.

## 2026-12-26 — Tamil ↔ English Translate Box & Personal Notes
- Added `POST /api/v1/translate` (`backend/internal/translate/sarvam.go`, `Service.Translate` with 24h Redis cache, handler + mocked unit tests) supporting bidirectional `en-to-ta` (Sarvam `mayura:v1` `modern-colloquial` + romanized transliteration) and `ta-to-en` (Tamil script and Tanglish).
- Added `Translate (EN ↔ TA)` and `My Notes` (`localStorage`-persisted, 1-click `+ Save to Notes` from translation output, instant local vocabulary matching) on `/learn` (`LearnTools.tsx`, `useNotes.ts`, `LearnPage.tsx`).

## 2026-12-26 — Remove Top-Left Masking Tape & Card Tape Accents
- Removed the top-left brown masking `TapeStrip` from the landing `"Vanakkam"` card (`LandingPage.tsx`) and removed corner `TapeStrip` overlays from all `/learn` mobile vocabulary cards (`LearnPage.tsx`).

## 2026-12-26 — Accurate Spoken Tamil Translation via Sarvam 105B
- Switched `backend/internal/translate/sarvam.go` from `mayura:v1` `/translate` (which flipped polarity on phrases like `"please stop over here"`) to `sarvam-105b` `/v1/chat/completions` (`reasoning_effort: "low"`, `temperature: 0`, strict JSON) returning accurate spoken Tamil + romanization in a single call.
- Bumped translation Redis cache prefix to `tr:v2:` in `backend/internal/service/service.go` to invalidate earlier inaccurate results.

## 2026-12-26 — Promote "Say this to the shopkeeper" as Flagship Feature
- Renamed and promoted `TranslateCard` (`LearnTools.tsx`) to **"Say this to the shopkeeper"** and rendered it always-visible at the top of `/learn` (`LearnPage.tsx`) rather than hidden behind a toggle.
- Added **"Say This to the Shopkeeper"** CTA on `LandingPage.tsx` linking to `/learn?focus=shopkeeper` with autofocus on the English prompt input.

## 2026-12-26 — Title "Don't know how to say it in Tamil? Try this" & Landing Section
- Retitled `TranslateCard` (`LearnTools.tsx`) to **"Don't know how to say it in Tamil? Try this"** and added it directly below the 1-screen lime hero section on `LandingPage.tsx` so visitors can use it straight on `/`.

## 2026-12-26 — Keep /learn Focused with Redirect to Home Translator
- Replaced the inline translator card on `/learn` (`LearnPage.tsx`) with a sky-blue (`#56c6ff`) **"Say Anything in Tamil"** (`Languages` icon) redirect pill placed in the green header linking back to `/#try-this`.

## 2026-12-26 — Multi-Device Polish & Translator Discoverability
- Added **"Or type what you want to say ↓"** anchor pill and tightened hero height (`82svh`/`88svh`) in `LandingPage.tsx` so mobile/laptop visitors immediately spot the translator section below the hero.
- Applied mobile/tablet/cross-device refinements across `index.html`, `index.css`, `LearnModals.tsx`, `LearnTools.tsx`, and `LearnPage.tsx`: `viewport-fit=cover`, safe-area footer bottom padding (`env(safe-area-inset-bottom)`), 16px coarse-pointer inputs (preventing iOS Safari auto-zoom), `touch-action: manipulation`, button `user-select: none`, keyboard `enterKeyHint`, `max-h-[90dvh] overflow-y-auto` scrollable modals, and 36px+ mobile touch targets on card action buttons.
- Removed `"kudai"` from the optional Tamil placeholder in `SuggestModal` (`LearnModals.tsx`), leaving `"e.g. chillarai vachukkonga"`.
- Added a mobile-only `"Scroll down ↓"` badge on the corner of the `50 Words / 50 Phrases` tab pill (`LearnPage.tsx`) that smooth-scrolls to `#vocab-list`.
- Replaced the mobile `"Scroll down ↓"` badge with an above-the-fold mobile header + single-row horizontal-swipe category chip strip (`.pt-scroll-row` in `index.css` + compact `< 640px` spacing in `LearnPage.tsx`) so Card #1 appears immediately on mobile without scrolling.

## 2026-12-26 — Shared Footer Contact & LinkedIn Connect Link
- Extracted `frontend/src/components/SiteFooter.tsx` shared by `LandingPage.tsx` and `LearnPage.tsx`, replacing `"Developer: roysaunok@gmail.com"` with `"For any issues, contact roysaunok@gmail.com"` and adding a **Connect** pill with an outlined LinkedIn logo linking to `https://www.linkedin.com/in/saunok-roy/`.

## 2026-12-26 — Native Browser Speech-to-Text in Translate Box
- Added browser-native Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) vertically centered circular mic icon button inside `TranslateCard`'s input box (`LearnTools.tsx`), automatically choosing `en-IN` or `ta-IN` based on translation direction and showing only when supported by the browser.
- Scaled down the `"SPOKEN TAMIL"` circular seal typography in `LandingPage.tsx` (`8px`/`10px` on mobile, `9px`/`11px` on `sm+`) so it sits cleanly inside the pink badge.
- Swapped hierarchy inside `ShowLocalModal` (`LearnModals.tsx`) so English pronunciation (`#ffd51f` pill) and meaning appear prominently inside the main card while Tamil script sits below as muted supporting text.

## 2026-12-27 — Prevent Untranslated Echo & Phonetic Transliteration
- Updated `backend/internal/translate/sarvam.go` with explicit `"Translate to spoken Tamil: "` framing, few-shot spoken Tamil examples, and an output validation + auto-retry guard (`isValidTranslation`) that rejects untranslated English echoes or phonetic English-in-Tamil-script outputs.
- Bumped translation Redis cache prefix to `tr:v3:` in `backend/internal/service/service.go` to drop previously cached bad outputs.

## 2026-12-27 — Automatic Retry & Timeout Headroom on Translation Requests
- Added automatic transient-failure retries (up to 2 retries on network failures or `5xx` responses) in `translateText` (`frontend/src/api/client.ts`) with Vitest coverage (`LearnTools.test.tsx`).
- Tuned backend timeout headroom (`8s` per Sarvam request in `sarvam.go`, `20s` handler timeout in `handler.go`, `25s` HTTP `WriteTimeout` in `main.go`) so backend retries complete cleanly instead of returning `500`/`504`.
- Returned HTTP `422` (`translate.ErrUnusableOutput`) when Sarvam already replied twice with unusable/echoed text so frontend stops retrying immediately instead of re-sending token-consuming requests.
- Updated `TranslateCard` subtitle (`LearnTools.tsx`) to prompt users to click the mic to speak when browser speech recognition is supported.

## 2026-12-27 — Make Translate Box the Main Hero Spotlight on Landing Page
- Reordered `LandingPage.tsx` so `TranslateCard` (`Don't know how to say it in Tamil? Try this`) sits directly inside the top lime hero above the fold, while the `"Vanakkam"` sample audio card and `Important Words` / `Important Phrases` CTAs sit seamlessly in the `#essentials` warm-paper section directly below.

## 2026-12-27 — Audible Pronunciation on Translate Output
- Added `POST /api/v1/tts` (`Service.SynthesizeTamil` reusing `tts.SarvamClient` `bulbul:v4-flash` `ta-IN` with 24h Redis MP3 caching and Tamil-script validation, plus `TestTTSEndpoint`).
- Added a circular speaker button on the side of `TranslateCard`'s output (`LearnTools.tsx`) calling `synthesizeTamilAudio` (`client.ts`) with in-memory `blobUrl` replay caching and loading/playing/error states.
- Updated landing hero headline (`LandingPage.tsx`, `index.html`, `prerender-seo.mjs`, `useAudioPlayer.test.ts`) to **"EVERYDAY / SPOKEN TAMIL"**.
- Updated `TranslateCard` subtitle (`LearnTools.tsx`) to `"Listen, Read or Show"`.

## 2026-12-27 — Buy Me a Coffee Header Button
- Moved the yellow **"Buy me a coffee"** pill button (`Coffee` icon from `lucide-react`) linking to `https://buymeacoffee.com/saunokroy` from `SiteFooter.tsx` to the top header in both `LandingPage.tsx` (next to `100 Audio`) and `LearnPage.tsx` (next to `Suggest`).

## 2026-12-27 — About & Privacy Policy Pages (AdSense Prep)
- Added lazy-loaded `/about` and `/privacy` routes in `frontend/src/pages/InfoPages.tsx` and `frontend/src/App.tsx`, disclosing local browser storage, Sarvam AI translation/TTS requests, suggestions, and Google AdSense cookies with opt-out links.
- Added `About` and `Privacy` links to `SiteFooter.tsx`, updated `frontend/public/sitemap.xml`, and extended `frontend/scripts/prerender-seo.mjs` (also fixing the stale `og:title` match) to emit `/about/index.html` and `/privacy/index.html`.

## 2026-12-27 — Refresh Repo Screenshots & README
- Recaptured live desktop (`1440x900`) and true mobile (`375x812`, `0px` overflow) screenshots from `https://everydaytamil.in` into `docs/screenshots/` (`landing-desktop.png`, `learn-words-desktop.png`, `learn-phrases-desktop.png`, `landing-mobile.png`, `learn-mobile.png`).
- Updated `README.md` with the live URL, new translator/TTS/notes/coffee/info-page features, `/api/v1/translate` and `/api/v1/tts` endpoints, deployment stack, and embedded mobile landing screenshot.

## 2026-12-27 — Use Spoken "left"/"right" Instead of idathu/valathu
- Replaced formal `வலது`/`இடது` (`valathu`/`idathu`) with everyday spoken `ரைட்`/`லெஃப்ட்` (`right`/`left`) in `seed/words.json` (word #20 example) and `seed/phrases.json` (phrases #19 and #20), re-seeded Neon Postgres, and regenerated only the 3 updated MP3 files.
- Updated `enToTaPrompt` (`backend/internal/translate/sarvam.go`) to always use `left`/`right` for directions and bumped the translation Redis cache prefix to `tr:v4:` in `backend/internal/service/service.go`.

## 2026-12-27 — Use Spoken "open"/"close" Instead of thirappaanga
- Replaced `திறப்பாங்கன்னு` (`thirappaangannu`) with `ஓபன் பண்ணுவாங்கன்னு` (`open pannuvaangannu`) in `seed/words.json` (word #37 `Medicine` example), re-seeded Neon Postgres, and regenerated only `example-37.mp3`.
- Updated `enToTaPrompt` (`backend/internal/translate/sarvam.go`) to consistently keep `open`/`close` for shops/doors and bumped the translation Redis cache prefix to `tr:v5:` in `backend/internal/service/service.go`.

## 2026-12-27 — Add "Click here to listen" Helper Label
- Added a compact `Click here to listen` caption (updating to `Loading...` / `Playing` / `Tap to retry`) underneath the circular speaker button in `TranslateCard` (`frontend/src/components/LearnTools.tsx`).

## 2026-12-27 — Refresh Open Graph Thumbnail & Meta Descriptions
- Regenerated `frontend/public/og-image.jpg` (`1200×630`, `97 KB`) from the fresh `docs/screenshots/landing-desktop.png` so link previews show the live translator hero instead of the old landing page.
- Updated `title`, `description`, `og:title`, `og:description`, `twitter:title`, `twitter:description`, and cache-busted `og:image`/`twitter:image` (`?v=2`) in `frontend/index.html`, `LandingPage.tsx`, and `prerender-seo.mjs`.

## 2026-12-28 — Switch Support Modal to Razorpay.me (UPI / Cards)
- Replaced the personal UPI QR / `upi://pay` flow in `SupportButton.tsx` with verified merchant checkout **`https://razorpay.me/@everydaytamil`** (GPay, PhonePe, Paytm, cards, netbanking) alongside the international Buy Me a Coffee fallback.
- Removed `frontend/public/upi-qr.jpg` and its `nginx.conf` rule so the personal UPI ID (`roysaunok@okaxis`) is no longer exposed publicly.

## 2026-12-29 — Add Translation Direction Caption Under Hero Title
- Added `English to Tamil • Tamil to English` caption directly beneath the `EVERYDAY SPOKEN TAMIL` heading in `frontend/src/pages/LandingPage.tsx`.

## 2026-12-29 — Anchor Translations with sarvam-translate:v1 (~1s Latency)
- Upgraded `backend/internal/translate/sarvam.go` to a fast 2-step Sarvam-only pipeline: anchor exact nouns and meaning via **`sarvam-translate:v1`** (~650ms), then adapt to spoken Chennai Tamil + Tanglish via **`sarvam-105b`** JSON mode (~300ms, `~1.0s` total avg).
- Rejected placeholder `"..."` and truncated outputs in `isValidTranslation`, added safe fallback to the verified `sarvam-translate:v1` output if rewrite fails twice, updated `sarvam_test.go`, and bumped translation Redis cache prefix to `tr:v6:` in `service.go`.

## 2026-12-29 — Parallel Dual-Anchor Sarvam Referee & Kinship Gender Guard
- Upgraded `backend/internal/translate/sarvam.go` to call **`sarvam-translate:v1`** and **`mayura:v1`** (`formal`) in **parallel** (`~700ms`), then pass both drafts + exact English source to **`sarvam-105b`** as a strict referee (`~300ms`, `~1.03s` avg total).
- Added deterministic `hasKinshipGenderConflict` guard (catches `sarvam-translate:v1`'s `brother -> sister` / `son -> daughter` inversions), rejected slash outputs like `தம்பி/தங்கச்சி`, added gender-safe fallback selection, bumped Redis cache prefix to `tr:v7:`, and expanded `sarvam_test.go`.

## 2026-12-29 — Multi-Agent QA Loop & Deterministic Tamil Transliterator
- Ran 4 rounds of independent live QA (180 initial cases across all 50 words, 50 phrases, kinship/gender, food/veggies, directions, polarity/pronouns, and `ta-to-en` Tamil + Tanglish) → reduced CRITICAL failures from `10` to **`0`**, fallbacks from `23/180` to **`0/29`**, retries from `27/180` to **`1/29`**, and missing/non-ASCII romanization to **`0`** (`~1.15s` avg, `0` errors/429s).
- Added pure-Go `TransliterateTamil` (`backend/internal/translate/translit.go` + 25 unit tests) so romanized pronunciation is always 0ms, plain-ASCII, and strictly 1-to-1 with Tamil script — eliminating LLM hallucinations like `Vanakkam` for `வெங்காயம்`, `ep-pō`, `Ammoo`, `Kariyapilailai`, and `Avvurudaiya`.
- Added slash-input prompt/fallback cleanup, JSON fallback key extractors (`translated_*` & `romanized_*`), semantic guards (statement-to-question, `காரம்` ≠ `salt`, `can you help me` role reversal, `accept` ≠ `open`, `wait for` reversal, `*` corruption), safe Chennai spoken-Tamil script normalizer, HTTP 429 retry, and bumped Redis cache prefix to `tr:v10:`.

## 2026-12-30 — Add Google AdSense Verification & ads.txt
- Added AdSense script (`ca-pub-3463790499016300`) to `frontend/index.html` (inherited by all prerendered routes).
- Created `frontend/public/ads.txt` (`google.com, pub-3463790499016300, DIRECT, f08c47fec0942fa0`) and added `/ads.txt` cache rule in `frontend/nginx.conf`.

## 2027-01-01 — Apply Adam's Builder Review Fixes (All 5 Items)
- **Multi-sentence splitting (`backend/internal/translate/sarvam.go`):** split 2–4 sentence inputs via `splitSentences` and translate each sentence in parallel so question words (`where` vs `when`) don't bleed across clauses; added `dish`/`dish-la`, `airport`/`airport-ukku`, and `allergy` to `tamilLoanwords` (`translit.go`).
- **Written → spoken Tamil normalizer (`sarvam.go`):** added `இருக்கிறதா`→`இருக்கா`, `இருக்கிறது`→`இருக்கு`, `வேண்டுமா`/`வேண்டும்`→`வேணுமா`/`வேணும்`, `சொல்லுங்கள்`/`கொடுங்கள்`/`வாருங்கள்`/`இருங்கள்`/`பாருங்கள்`→`-ங்க`, and `-உடைய`→`-ஓட` forms; bumped Redis cache prefix to `tr:v11:` (`service.go`).
- **Exact phrasebook promotion + `Show` button (`frontend/src/components/LearnTools.tsx`):** serve exact word/phrase matches directly as the main result with instant pre-generated MP3 audio (`0ms`, `0` API calls), and add a full-screen **Show** modal next to **Copy**.
- **Hyphen-insensitive search (`frontend/src/pages/LearnPage.tsx` & `LearnTools.tsx`):** strip hyphens during search matching so `"evlo"` finds `"ev-LO"` and `"kudunga"` finds `"ku-dun-ga"`.

## 2027-01-01 — Standardize evvalavu -> evlo Everywhere
- Updated word #4 (`How much`) and its example in `seed/words.json` from `எவ்வளவு`/`evvalavu`/`ev-VA-la-vu` to `எவ்ளோ`/`evlo`/`ev-LO`, re-seeded Neon Postgres, and regenerated only `word-4.mp3` and `example-4.mp3`.
- Added `{"எவ்வளவு", "எவ்ளோ"}` to `spokenTamilReplacements` (`sarvam.go`), `"எவ்ளோ": "evlo"` to `tamilLoanwords` (`translit.go`), and bumped Redis cache prefix to `tr:v12:` (`service.go`).
