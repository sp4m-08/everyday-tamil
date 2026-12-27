import { useEffect, useState, type CSSProperties } from "react";
import { ArrowRight, Coffee, Sparkles } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import {
  fetchAllVocabulary,
  getCachedVocabulary,
  resolveApiUrl,
  type Phrase,
  type Word,
} from "../api/client";
import { AudioButton } from "../components/AudioButton";
import { KolamAccent } from "../components/KolamAccent";
import { TranslateCard } from "../components/LearnTools";
import { ScallopedBadge, StickerDaisy, TapeStrip } from "../components/PlayfulAccents";
import { SiteFooter } from "../components/SiteFooter";
import { useAudioPlayer } from "../hooks/useAudioPlayer";
import { useNotes } from "../hooks/useNotes";
import { usePageMeta } from "../hooks/usePageMeta";

const HEADLINE_LINES = ["EVERYDAY", "SPOKEN TAMIL"];

export function LandingPage() {
  const { hash } = useLocation();
  const focusTryThis = hash === "#try-this";
  const { activeId, status, errorId, togglePlay } = useAudioPlayer();
  const { appendNote } = useNotes();

  useEffect(() => {
    if (!focusTryThis) return;
    document.getElementById("try-this")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focusTryThis]);

  const [vocab, setVocab] = useState<{ words: Word[]; phrases: Phrase[] }>(() => {
    const cached = getCachedVocabulary();
    return { words: cached?.words ?? [], phrases: cached?.phrases ?? [] };
  });

  usePageMeta({
    title: "Everyday Tamil — Spoken Tamil Words & Phrases with Audio",
    description:
      "New to Tamil Nadu? Say or type anything in English for instant spoken Tamil, or learn the 50 most important words and 50 everyday phrases with audio—free, offline-ready, no login.",
    canonicalPath: "/",
  });

  useEffect(() => {
    const warm = () => {
      void import("./LearnPage");
      void fetchAllVocabulary()
        .then((snap) => setVocab({ words: snap.words, phrases: snap.phrases }))
        .catch(() => {});
      void fetch(resolveApiUrl("/audio/word-1.mp3")).catch(() => {});
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === "function") {
      const id = w.requestIdleCallback(warm, { timeout: 1500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(warm, 500);
    return () => window.clearTimeout(timer);
  }, []);

  let letterIndex = 0;

  return (
    <div className="min-h-[100svh] overflow-x-hidden bg-[#fffaf0] text-[#0d4f20]">
      {/* Main lime hero featuring the live spoken-Tamil translator at the top */}
      <div className="pt-hero-canvas pt-grainy relative flex min-h-[82svh] flex-col overflow-hidden pb-12 sm:min-h-[86svh] sm:pb-16">
        {/* Floating background kolam & sticker daisies */}
        <div
          className="pointer-events-none absolute left-1/2 top-[44%] z-0 -translate-x-1/2 -translate-y-1/2 opacity-80"
          aria-hidden="true"
        >
          <KolamAccent variant="frame" className="h-[340px] w-[340px] sm:h-[460px] sm:w-[460px]" />
        </div>

        <StickerDaisy
          petals={8}
          color="#ffd51f"
          center="#ff7a1a"
          className="pointer-events-none absolute left-3 top-24 z-1 hidden h-16 w-16 drop-shadow-[0_6px_4px_rgba(13,79,32,0.22)] sm:block md:left-10 md:top-28 md:h-20 md:w-20"
        />
        <StickerDaisy
          petals={10}
          color="#ff6fb0"
          center="#fffdf4"
          className="pointer-events-none absolute right-3 top-24 z-1 hidden h-16 w-16 drop-shadow-[0_6px_4px_rgba(13,79,32,0.22)] sm:block md:right-12 md:top-28 md:h-22 md:w-22"
        />
        <StickerDaisy
          petals={6}
          color="#56c6ff"
          center="#ffd51f"
          className="pointer-events-none absolute bottom-20 left-6 z-1 hidden h-14 w-14 drop-shadow-[0_6px_4px_rgba(13,79,32,0.28)] lg:block"
        />
        <StickerDaisy
          petals={6}
          color="#c9f227"
          center="#ff6fb0"
          className="pointer-events-none absolute bottom-24 right-8 z-1 hidden h-14 w-14 drop-shadow-[0_6px_4px_rgba(13,79,32,0.28)] lg:block"
        />

        {/* Curved green hill transitioning into warm paper */}
        <svg
          className="pointer-events-none absolute -bottom-px left-0 z-0 h-10 w-full sm:h-16"
          viewBox="0 0 1600 120"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path d="M0 70 Q800 -20 1600 70 L1600 120 L0 120Z" fill="#26ad46" />
          <path d="M0 84 Q800 0 1600 84 L1600 120 L0 120Z" fill="#1f9e3c" />
          <path d="M0 98 Q800 22 1600 98 L1600 120 L0 120Z" fill="#fffaf0" />
        </svg>

        {/* Top Navigation */}
        <header className="relative z-20 mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-8 sm:py-4">
          <Link
            to="/"
            aria-label="Everyday Tamil home"
            className="group inline-flex items-center gap-2.5 focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-[#3b1d0a]"
          >
            <ScallopedBadge
              size={54}
              className="h-11 w-11 drop-shadow-[0_4px_0_rgba(13,79,32,0.3)] transition-transform duration-300 group-hover:-rotate-12 group-hover:scale-105 sm:h-14 sm:w-14"
            />
            <span className="pt-display hidden text-sm font-extrabold tracking-[0.04em] text-[#0d4f20] uppercase sm:inline">
              Everyday Tamil
            </span>
          </Link>

          <nav
            aria-label="Primary"
            className="pt-pill hidden items-center gap-1 rounded-full bg-[#fffaf0] p-1 md:inline-flex"
          >
            <Link
              to="/"
              className="pt-display rounded-full bg-[#c9f227] px-4 py-1.5 text-[13px] font-extrabold tracking-[0.05em] text-[#0d4f20] uppercase"
            >
              Home
            </Link>
            <Link
              to="/learn?tab=words"
              className="pt-display rounded-full px-4 py-1.5 text-[13px] font-extrabold tracking-[0.05em] text-[#0d4f20] uppercase transition-colors hover:bg-[#c9f227]/60"
            >
              50 Words
            </Link>
            <Link
              to="/learn?tab=phrases"
              className="pt-display rounded-full px-4 py-1.5 text-[13px] font-extrabold tracking-[0.05em] text-[#0d4f20] uppercase transition-colors hover:bg-[#c9f227]/60"
            >
              50 Phrases
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <a
              href="https://buymeacoffee.com/saunokroy"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Buy Saunok Roy a coffee on Buy Me a Coffee"
              className="pt-pill pt-pill-interactive inline-flex items-center gap-1.5 rounded-full bg-[#ffd51f] px-3 py-2 text-xs font-extrabold tracking-[0.04em] text-[#3b1d0a] uppercase focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a] sm:px-3.5 sm:text-[13px]"
            >
              <Coffee className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
              <span className="pt-display sm:hidden">Coffee</span>
              <span className="pt-display hidden sm:inline">Buy me a coffee</span>
            </a>

            <Link
              to="/learn"
              className="pt-pill pt-pill-interactive inline-flex items-center gap-2 rounded-full bg-[#ff6fb0] px-3.5 py-2 text-xs font-extrabold tracking-[0.05em] text-[#0d4f20] uppercase focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a] sm:px-4 sm:text-[13px]"
            >
              <span className="pt-display">100 Audio</span>
              <span className="grid h-5 w-5 place-items-center rounded-full bg-[#0d4f20] text-[10px] font-bold text-[#c9f227]">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
              </span>
            </Link>
          </div>
        </header>

        {/* Main Hero: Headline + Primary Spoken-Tamil Translator */}
        <main className="relative z-10 mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-4 pb-4 pt-1 text-center sm:px-8 sm:pt-2">
          <p className="pt-display mb-1.5 flex flex-wrap items-center justify-center gap-2 text-xs font-extrabold tracking-[0.07em] text-[#0d4f20] uppercase sm:mb-2 sm:gap-3 sm:text-base">
            <span>New to Tamil Nadu?</span>
            <ScallopedBadge
              size={64}
              className="h-10 w-10 -rotate-8 drop-shadow-[0_4px_0_rgba(13,79,32,0.28)] sm:h-14 sm:w-14"
            />
            <span>Don&rsquo;t sweat it.</span>
          </p>

          <h1
            aria-label={HEADLINE_LINES.join(" ")}
            className="pt-display pt-display-shadow flex flex-col items-center text-[clamp(28px,7.6vw,72px)] font-extrabold leading-[0.88] tracking-[-0.02em] text-[#0d4f20] uppercase"
          >
            {HEADLINE_LINES.map((line, li) => (
              <span key={li} className="flex whitespace-nowrap" aria-hidden="true">
                {Array.from(line).map((ch, ci) =>
                  ch === " " ? (
                    <span key={ci} className="inline-block w-[0.2em]" />
                  ) : (
                    <span
                      key={ci}
                      className="pt-letter"
                      style={{ "--i": letterIndex++ } as CSSProperties}
                    >
                      {ch}
                    </span>
                  ),
                )}
              </span>
            ))}
          </h1>

          {/* Highlighted Translator Box directly in the Hero */}
          <div className="pt-hero-sticker mt-4 w-full max-w-3xl text-left sm:mt-5">
            <TranslateCard
              words={vocab.words}
              phrases={vocab.phrases}
              autoFocus={focusTryThis}
              onSaveToNotes={appendNote}
            />
          </div>

          <div className="pt-hero-sticker mt-4 flex flex-wrap items-center justify-center gap-3">
            <a
              href="#essentials"
              onClick={(e) => {
                e.preventDefault();
                document.getElementById("essentials")?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className="pt-display inline-flex items-center gap-1 rounded-full border-2 border-[#0d4f20] bg-[#fffaf0]/90 px-4 py-1.5 text-xs font-extrabold tracking-[0.03em] text-[#0d4f20] shadow-[0_3px_0_#0d4f20] transition-transform hover:-translate-y-0.5 hover:bg-[#ffd51f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a]"
            >
              <span>Browse the 50 essentials ↓</span>
            </a>
          </div>
        </main>
      </div>

      {/* Essentials Section: Vanakkam Audio Sample + 50 Words / 50 Phrases CTAs */}
      <section
        id="essentials"
        aria-label="50 most important spoken Tamil words and phrases"
        className="mx-auto w-full max-w-5xl scroll-mt-4 px-4 pb-12 pt-6 sm:px-8 sm:pb-16 sm:pt-10"
      >
        <div className="flex flex-col items-center justify-center gap-6 sm:flex-row sm:items-center sm:gap-9">
          {/* Tilted Paper/Peach Sample Audio Card */}
          <div className="relative w-full max-w-sm shrink-0 -rotate-2 sm:w-[340px]">
            <TapeStrip kind="clear" x="84%" y="98%" w="26%" r={-18} />

            <section
              aria-label="Sample pronunciation"
              className="pt-peach-card pt-grainy relative rounded-xl p-4 text-left sm:p-5"
            >
              <div className="relative z-10 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <KolamAccent variant="mark" className="h-4 w-4" />
                    <span className="pt-display text-[11px] font-bold tracking-[0.14em] text-[#7c3510] uppercase">
                      Try one now
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
                    <span className="whitespace-nowrap rounded-lg border-2 border-[#3b1d0a] bg-[#ffd51f] px-2.5 py-0.5 text-xl font-extrabold tracking-[-0.01em] text-[#3b1d0a] sm:text-2xl">
                      va-NAK-kam
                    </span>
                    <span className="text-base font-extrabold text-[#3b1d0a] sm:text-lg">
                      Hello / Greetings
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-medium text-[#7c3510]/85 sm:text-sm">
                    <span>வணக்கம்</span>
                    <span className="mx-1.5">·</span>
                    <span className="pt-hand text-base font-semibold">vanakkam</span>
                  </p>
                </div>

                <AudioButton
                  id="sample-vanakkam"
                  url="/audio/word-1.mp3"
                  label="Play Vanakkam pronunciation"
                  activeId={activeId}
                  status={status}
                  errorId={errorId}
                  onToggle={togglePlay}
                />
              </div>
            </section>
          </div>

          {/* Primary CTAs & Spoken Tamil Seal */}
          <div className="flex flex-col items-center gap-4 text-center sm:items-start sm:text-left">
            <div>
              <h2 className="pt-display text-2xl font-extrabold tracking-[-0.01em] text-[#0d4f20] uppercase sm:text-3xl">
                Learn the 50 Essentials
              </h2>
              <p className="mt-1.5 max-w-md text-sm font-semibold leading-snug text-[#0d4f20]/80 sm:text-base">
                Spoken Tamil words &amp; phrases for shops, autos, and neighbors in Tamil Nadu—with real voice audio.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-start">
              <Link
                to="/learn?tab=words"
                className="pt-btn whitespace-nowrap px-5 py-3 text-sm focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[#3b1d0a] sm:py-3.5"
              >
                <span>Important Words</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>
              <Link
                to="/learn?tab=phrases"
                className="pt-btn whitespace-nowrap !bg-[#fffaf0] !text-[#0d4f20] px-5 py-3 text-sm focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[#3b1d0a] sm:py-3.5"
              >
                <span>Important Phrases</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>

              <div
                aria-hidden="true"
                className="grid h-[60px] w-[60px] shrink-0 rotate-12 place-items-center rounded-full bg-[#ff6fb0] p-1.5 text-center shadow-[0_0_0_4px_#fffaf0,0_8px_14px_rgba(0,50,10,0.28)] sm:h-[66px] sm:w-[66px]"
              >
                <span className="pt-display text-[8px] leading-tight font-extrabold tracking-[0.03em] text-[#0d4f20] uppercase sm:text-[9px]">
                  <b className="block text-[10px] text-[#fffaf0] drop-shadow-[0_1.5px_0_#0d4f20] sm:text-[11px]">
                    SPOKEN
                  </b>
                  TAMIL
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <SiteFooter variant="green" />
    </div>
  );
}
