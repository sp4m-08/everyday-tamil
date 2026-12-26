import { useCallback, useEffect, useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { AlertCircle, Search, X } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import {
  fetchCategories,
  fetchPhrases,
  fetchWords,
  type Category,
  type Phrase,
  type Word,
} from "../api/client";
import { AudioButton } from "../components/AudioButton";
import { KolamAccent } from "../components/KolamAccent";
import { ScallopedBadge, StickerDaisy, TapeStrip } from "../components/PlayfulAccents";
import { useAudioPlayer } from "../hooks/useAudioPlayer";

gsap.registerPlugin(useGSAP);

type TabType = "words" | "phrases";

function parseTab(raw: string | null): TabType {
  return raw === "phrases" ? "phrases" : "words";
}

export function LearnPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = parseTab(searchParams.get("tab"));

  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");

  const [words, setWords] = useState<Word[]>([]);
  const [phrases, setPhrases] = useState<Phrase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const listRef = useRef<HTMLElement | null>(null);

  const { activeId, status, errorId, playbackRate, setPlaybackRate, togglePlay, stop } =
    useAudioPlayer();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 200);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    fetchCategories(controller.signal)
      .then((items) => setCategories(items))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
      });
    return () => controller.abort();
  }, [reloadKey]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    const request =
      activeTab === "words"
        ? fetchWords(selectedCategory, debouncedQuery, controller.signal).then((data) => {
            setWords(data);
          })
        : fetchPhrases(selectedCategory, debouncedQuery, controller.signal).then((data) => {
            setPhrases(data);
          });

    request
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Could not load vocabulary.");
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [activeTab, selectedCategory, debouncedQuery, reloadKey]);

  useGSAP(
    () => {
      if (loading || error) return;
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
      const targets = listRef.current?.querySelectorAll(".pt-anim-item");
      if (!targets?.length) return;

      gsap.from(targets, {
        y: 16,
        opacity: 0,
        duration: 0.35,
        ease: "back.out(1.4)",
        stagger: 0.025,
        clearProps: "all",
      });
    },
    {
      scope: listRef,
      dependencies: [activeTab, loading, error, selectedCategory, debouncedQuery, words.length, phrases.length],
      revertOnUpdate: true,
    },
  );

  const handleTabChange = useCallback(
    (nextTab: TabType) => {
      if (nextTab === activeTab) return;
      stop();
      setSearchParams({ tab: nextTab }, { replace: true });
    },
    [activeTab, setSearchParams, stop],
  );

  const handleRetry = () => {
    setReloadKey((k) => k + 1);
  };

  const clearFilters = () => {
    setSelectedCategory("");
    setQuery("");
    setDebouncedQuery("");
  };

  const hasActiveFilters = selectedCategory !== "" || debouncedQuery !== "";
  const activeCount = activeTab === "words" ? words.length : phrases.length;

  return (
    <div className="min-h-[100svh] overflow-x-hidden bg-[#fffaf0] text-[#0d4f20]">
      {/* Lime-to-paper curved header banner */}
      <header className="pt-hero-canvas pt-grainy relative overflow-hidden pb-12 sm:pb-16">
        <StickerDaisy
          petals={8}
          color="#ffd51f"
          center="#ff7a1a"
          className="pointer-events-none absolute -right-4 top-16 z-1 hidden h-16 w-16 opacity-90 sm:block md:right-8"
        />

        <div className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-8 sm:py-4">
          <Link
            to="/"
            aria-label="Everyday Tamil home"
            className="group inline-flex items-center gap-2.5 focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-[#3b1d0a]"
          >
            <ScallopedBadge
              size={50}
              className="h-11 w-11 drop-shadow-[0_4px_0_rgba(13,79,32,0.3)] transition-transform duration-300 group-hover:-rotate-12 group-hover:scale-105 sm:h-12 sm:w-12"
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
              className="pt-display rounded-full px-4 py-1.5 text-[13px] font-extrabold tracking-[0.05em] text-[#0d4f20] uppercase transition-colors hover:bg-[#c9f227]/60"
            >
              Home
            </Link>
            <button
              type="button"
              onClick={() => handleTabChange("words")}
              className={`pt-display cursor-pointer rounded-full px-4 py-1.5 text-[13px] font-extrabold tracking-[0.05em] text-[#0d4f20] uppercase transition-colors ${
                activeTab === "words" ? "bg-[#c9f227]" : "hover:bg-[#c9f227]/60"
              }`}
            >
              50 Words
            </button>
            <button
              type="button"
              onClick={() => handleTabChange("phrases")}
              className={`pt-display cursor-pointer rounded-full px-4 py-1.5 text-[13px] font-extrabold tracking-[0.05em] text-[#0d4f20] uppercase transition-colors ${
                activeTab === "phrases" ? "bg-[#c9f227]" : "hover:bg-[#c9f227]/60"
              }`}
            >
              50 Phrases
            </button>
          </nav>

          {/* Yellow sticker speed toggle */}
          <div
            role="group"
            aria-label="Playback speed"
            className="inline-flex items-center rounded-full border-[2.5px] border-[#3b1d0a] bg-[#ffd51f] p-1 shadow-[0_4px_0_#3b1d0a]"
          >
            <button
              type="button"
              onClick={() => setPlaybackRate(1)}
              aria-pressed={playbackRate === 1}
              className={`pt-display cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-extrabold tracking-[0.04em] uppercase transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a] sm:px-3 sm:text-xs ${
                playbackRate === 1
                  ? "bg-[#3b1d0a] text-[#ffd51f]"
                  : "text-[#3b1d0a] hover:bg-[#3b1d0a]/10"
              }`}
            >
              Normal 1x
            </button>
            <button
              type="button"
              onClick={() => setPlaybackRate(0.75)}
              aria-pressed={playbackRate === 0.75}
              className={`pt-display cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-extrabold tracking-[0.04em] uppercase transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a] sm:px-3 sm:text-xs ${
                playbackRate === 0.75
                  ? "bg-[#3b1d0a] text-[#ffd51f]"
                  : "text-[#3b1d0a] hover:bg-[#3b1d0a]/10"
              }`}
            >
              Slow 0.75x
            </button>
          </div>
        </div>

        <div className="relative z-10 mx-auto mt-2 flex w-full max-w-6xl flex-col gap-4 px-4 sm:mt-4 sm:flex-row sm:items-end sm:justify-between sm:px-8">
          <div>
            <div className="flex items-center gap-2">
              <KolamAccent variant="mark" className="h-5 w-5" />
              <span className="pt-display text-xs font-extrabold tracking-[0.14em] text-[#0d4f20] uppercase">
                Spoken Tamil · TA-IN
              </span>
            </div>
            <h1 className="pt-display pt-display-shadow mt-1 text-4xl font-extrabold leading-[0.88] tracking-[-0.02em] text-[#0d4f20] uppercase sm:text-6xl">
              50 Most Important
            </h1>
            <p className="mt-2 max-w-md text-sm font-semibold text-[#0d4f20]/90 sm:text-base">
              Tap any word or phrase to hear natural Tamil Nadu pronunciation.
            </p>
          </div>

          {/* Chunky bordered pill tabs */}
          <div
            role="tablist"
            aria-label="Vocabulary sections"
            className="pt-pill inline-flex w-full rounded-full bg-[#fffaf0] p-1.5 sm:w-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "words"}
              onClick={() => handleTabChange("words")}
              className={`pt-display flex-1 cursor-pointer rounded-full px-5 py-2 text-sm font-extrabold tracking-[0.04em] uppercase transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a] sm:flex-none ${
                activeTab === "words"
                  ? "border-2 border-[#0d4f20] bg-[#ffd51f] text-[#0d4f20]"
                  : "text-[#0d4f20]/75 hover:bg-[#c9f227]/40 hover:text-[#0d4f20]"
              }`}
            >
              50 Words
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "phrases"}
              onClick={() => handleTabChange("phrases")}
              className={`pt-display flex-1 cursor-pointer rounded-full px-5 py-2 text-sm font-extrabold tracking-[0.04em] uppercase transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a] sm:flex-none ${
                activeTab === "phrases"
                  ? "border-2 border-[#0d4f20] bg-[#ff6fb0] text-[#0d4f20]"
                  : "text-[#0d4f20]/75 hover:bg-[#c9f227]/40 hover:text-[#0d4f20]"
              }`}
            >
              50 Phrases
            </button>
          </div>
        </div>

        {/* Curved green hill wave into warm paper */}
        <svg
          className="pointer-events-none absolute -bottom-px left-0 h-8 w-full sm:h-12"
          viewBox="0 0 1600 120"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path d="M0 70 Q800 -20 1600 70 L1600 120 L0 120Z" fill="#26ad46" />
          <path d="M0 84 Q800 0 1600 84 L1600 120 L0 120Z" fill="#1f9e3c" />
          <path d="M0 98 Q800 22 1600 98 L1600 120 L0 120Z" fill="#fffaf0" />
        </svg>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-4 sm:px-8">
        {/* Search & Category Sticker Controls */}
        <section aria-label="Search and filters" className="space-y-4">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0d4f20]"
              aria-hidden="true"
            />
            <input
              id="tamil-search"
              name="q"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search English or romanized Tamil (e.g. water, thanni)..."
              aria-label="Search words or phrases"
              maxLength={100}
              className="h-12 w-full rounded-full border-[2.5px] border-[#0d4f20] bg-[#fffdf4] pl-11 pr-11 text-sm font-semibold text-[#0d4f20] shadow-[0_4px_0_#0d4f20] placeholder:font-medium placeholder:text-[#0d4f20]/55 focus:bg-white focus:outline-3 focus:outline-offset-2 focus:outline-[#ffd51f]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-3.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-full border border-[#0d4f20]/30 bg-[#ffd51f] p-1 text-[#0d4f20] hover:bg-[#ff6fb0] focus-visible:outline-2 focus-visible:outline-[#0d4f20]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by category">
            <button
              type="button"
              onClick={() => setSelectedCategory("")}
              aria-pressed={selectedCategory === ""}
              className={`pt-display cursor-pointer rounded-full border-2 border-[#0d4f20] px-3.5 py-1.5 text-xs font-extrabold tracking-[0.04em] uppercase transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a] ${
                selectedCategory === ""
                  ? "bg-[#0d4f20] text-[#c9f227] shadow-[0_3px_0_#08391a]"
                  : "bg-[#fffdf4] text-[#0d4f20] shadow-[0_2px_0_#0d4f20] hover:-translate-y-0.5 hover:bg-[#c9f227]/60"
              }`}
            >
              All
            </button>
            {categories.map((cat) => {
              const active = selectedCategory === cat.slug;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.slug)}
                  aria-pressed={active}
                  className={`pt-display cursor-pointer rounded-full border-2 border-[#0d4f20] px-3.5 py-1.5 text-xs font-extrabold tracking-[0.04em] uppercase transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a] ${
                    active
                      ? "bg-[#0d4f20] text-[#c9f227] shadow-[0_3px_0_#08391a]"
                      : "bg-[#fffdf4] text-[#0d4f20] shadow-[0_2px_0_#0d4f20] hover:-translate-y-0.5 hover:bg-[#c9f227]/60"
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>
        </section>

        {error && (
          <div
            role="alert"
            className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-[2.5px] border-[#3b1d0a] bg-[#ff6fb0]/30 px-4 py-3 text-sm font-semibold text-[#3b1d0a] shadow-[0_4px_0_#3b1d0a]"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Could not load {activeTab}: {error}</span>
            </div>
            <button
              type="button"
              onClick={handleRetry}
              className="pt-btn px-4 py-1.5 text-xs"
            >
              Retry
            </button>
          </div>
        )}

        <section ref={listRef} className="mt-6" aria-live="polite">
          {loading ? (
            <LoadingSkeleton />
          ) : !error && activeCount === 0 ? (
            <div className="pt-card rounded-2xl px-6 py-12 text-center">
              <p className="pt-display text-xl font-extrabold text-[#0d4f20] uppercase">
                No matching {activeTab} found
              </p>
              <p className="mt-1.5 text-sm font-medium text-[#0d4f20]/80">
                Try a different English word, romanization, or category.
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="pt-btn mt-5 px-5 py-2 text-xs"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : activeTab === "words" ? (
            <WordsView
              words={words}
              activeId={activeId}
              status={status}
              errorId={errorId}
              onToggle={togglePlay}
            />
          ) : (
            <PhrasesView
              phrases={phrases}
              activeId={activeId}
              status={status}
              errorId={errorId}
              onToggle={togglePlay}
            />
          )}
        </section>
      </main>

      <footer className="border-t-2 border-[#0d4f20]/15 bg-[#fffdf4] py-4 text-center text-xs font-semibold text-[#0d4f20]/80">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-2 gap-y-1 px-4 sm:px-8">
          <span className="pt-display font-extrabold uppercase tracking-[0.05em] text-[#0d4f20]">
            Everyday Tamil
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Developer:{" "}
            <a
              href="mailto:roysaunok@gmail.com"
              className="font-bold text-[#0d4f20] underline decoration-[#ffd51f] decoration-2 underline-offset-2 hover:text-[#3b1d0a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a]"
            >
              roysaunok@gmail.com
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
}

interface SharedAudioProps {
  activeId: string | null;
  status: "idle" | "loading" | "playing" | "error";
  errorId: string | null;
  onToggle: (id: string, url: string) => void;
}

function WordsView({
  words,
  activeId,
  status,
  errorId,
  onToggle,
}: SharedAudioProps & { words: Word[] }) {
  return (
    <>
      {/* Mobile stacked paper cards with torn tape accent */}
      <ul className="space-y-4 md:hidden">
        {words.map((word, idx) => (
          <li
            key={word.id}
            className="pt-anim-item pt-card pt-grainy relative rounded-2xl p-4"
          >
            <TapeStrip
              kind={idx % 2 === 0 ? "masking" : "washi"}
              x="86%"
              y="0%"
              w="28%"
              r={idx % 2 === 0 ? 10 : -8}
            />
            <div className="relative z-10 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="pt-display text-xs font-extrabold text-[#0d4f20]/70">
                    #{word.position}
                  </span>
                  <span className="rounded-full border border-[#0d4f20] bg-[#c9f227] px-2.5 py-0.5 text-[11px] font-bold text-[#0d4f20]">
                    {word.category_name}
                  </span>
                </div>
                <h2 className="mt-1.5 text-xl font-extrabold text-[#0d4f20] break-words">
                  {word.english}
                </h2>
                <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
                  <span className="rounded-lg border-2 border-[#0d4f20] bg-[#ffd51f] px-2.5 py-0.5 text-base font-extrabold text-[#3b1d0a] break-words">
                    {word.pronunciation}
                  </span>
                  <span className="text-sm font-bold text-[#3b1d0a] break-words">
                    {word.romanized}
                  </span>
                </div>
                <p className="mt-1 text-xs font-medium text-[#0d4f20]/70 break-words">
                  {word.tamil}
                </p>
              </div>

              <AudioButton
                id={`word-${word.id}`}
                url={word.word_audio_url}
                label={`Play word ${word.english}`}
                activeId={activeId}
                status={status}
                errorId={errorId}
                onToggle={onToggle}
                compact
              />
            </div>

            <div className="relative z-10 mt-3.5 border-t-2 border-dashed border-[#0d4f20]/20 pt-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <p className="text-[15px] font-bold text-[#0d4f20] break-words">
                    {word.example_english}
                  </p>
                  <p className="text-sm font-bold text-[#3b1d0a] break-words">
                    {word.example_romanized}
                  </p>
                  <p className="text-xs font-normal text-[#0d4f20]/65 break-words">
                    {word.example_tamil}
                  </p>
                </div>
                <AudioButton
                  id={`word-ex-${word.id}`}
                  url={word.example_audio_url}
                  label={`Play example sentence for ${word.english}`}
                  activeId={activeId}
                  status={status}
                  errorId={errorId}
                  onToggle={onToggle}
                  idleText="Example"
                  compact
                />
              </div>
            </div>
          </li>
        ))}
      </ul>

      {/* Desktop bordered paper table */}
      <div className="pt-card hidden overflow-hidden rounded-2xl md:block">
        <table className="w-full table-fixed border-collapse text-left">
          <thead>
            <tr className="pt-display border-b-[2.5px] border-[#0d4f20] bg-[#c9f227] text-xs font-extrabold tracking-[0.06em] text-[#0d4f20] uppercase">
              <th scope="col" className="w-[18%] px-4 py-3.5">
                English
              </th>
              <th scope="col" className="w-[22%] px-4 py-3.5">
                Tamil Word
              </th>
              <th scope="col" className="w-[24%] px-4 py-3.5">
                Pronunciation
              </th>
              <th scope="col" className="w-[36%] px-4 py-3.5">
                Example
              </th>
            </tr>
          </thead>
          <tbody className="divide-y-2 divide-[#0d4f20]/15 bg-[#fffaf0]">
            {words.map((word) => (
              <tr
                key={word.id}
                className="pt-anim-item align-top transition-colors hover:bg-[#fffdf4]"
              >
                <td className="px-4 py-4">
                  <div className="text-base font-extrabold text-[#0d4f20] break-words">
                    {word.english}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold text-[#0d4f20]/65">
                      #{word.position}
                    </span>
                    <span className="rounded-full border border-[#0d4f20]/40 bg-[#c9f227]/60 px-2 py-0.5 text-[11px] font-bold text-[#0d4f20]">
                      {word.category_name}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-4">
                  <div className="text-base font-extrabold text-[#0d4f20] break-words">
                    {word.romanized}
                  </div>
                  <div className="mt-0.5 text-xs font-medium text-[#0d4f20]/70 break-words">
                    {word.tamil}
                  </div>
                </td>
                <td className="px-4 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-lg border-2 border-[#0d4f20] bg-[#ffd51f]/80 px-2.5 py-0.5 text-sm font-extrabold text-[#3b1d0a] break-words">
                      {word.pronunciation}
                    </span>
                    <AudioButton
                      id={`word-${word.id}`}
                      url={word.word_audio_url}
                      label={`Play word ${word.english}`}
                      activeId={activeId}
                      status={status}
                      errorId={errorId}
                      onToggle={onToggle}
                      compact
                    />
                  </div>
                </td>
                <td className="px-4 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-bold text-[#0d4f20] break-words">
                        {word.example_english}
                      </p>
                      <p className="text-[13px] font-semibold text-[#3b1d0a] break-words">
                        {word.example_romanized}
                      </p>
                      <p className="text-xs font-normal text-[#0d4f20]/65 break-words">
                        {word.example_tamil}
                      </p>
                    </div>
                    <AudioButton
                      id={`word-ex-${word.id}`}
                      url={word.example_audio_url}
                      label={`Play example sentence for ${word.english}`}
                      activeId={activeId}
                      status={status}
                      errorId={errorId}
                      onToggle={onToggle}
                      compact
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function PhrasesView({
  phrases,
  activeId,
  status,
  errorId,
  onToggle,
}: SharedAudioProps & { phrases: Phrase[] }) {
  return (
    <>
      {/* Mobile stacked paper cards with torn tape accent */}
      <ul className="space-y-4 md:hidden">
        {phrases.map((phrase, idx) => (
          <li
            key={phrase.id}
            className="pt-anim-item pt-card pt-grainy relative rounded-2xl p-4"
          >
            <TapeStrip
              kind={idx % 2 === 0 ? "print" : "masking"}
              x="86%"
              y="0%"
              w="28%"
              r={idx % 2 === 0 ? -9 : 11}
            />
            <div className="relative z-10 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="pt-display text-xs font-extrabold text-[#0d4f20]/70">
                    #{phrase.position}
                  </span>
                  <span className="rounded-full border border-[#0d4f20] bg-[#ff6fb0]/65 px-2.5 py-0.5 text-[11px] font-bold text-[#0d4f20]">
                    {phrase.category_name}
                  </span>
                </div>
                <h2 className="mt-1.5 text-xl font-extrabold text-[#0d4f20] break-words">
                  {phrase.english}
                </h2>
                <p className="mt-1.5 inline-block rounded-lg border-2 border-[#0d4f20] bg-[#ffd51f]/80 px-2.5 py-0.5 text-[15px] font-extrabold text-[#3b1d0a] break-words">
                  {phrase.pronunciation}
                </p>
                <p className="mt-1 text-xs font-medium text-[#0d4f20]/70 break-words">
                  {phrase.tamil}
                </p>
              </div>

              <AudioButton
                id={`phrase-${phrase.id}`}
                url={phrase.audio_url}
                label={`Play phrase ${phrase.english}`}
                activeId={activeId}
                status={status}
                errorId={errorId}
                onToggle={onToggle}
                compact
              />
            </div>
          </li>
        ))}
      </ul>

      {/* Desktop bordered paper table */}
      <div className="pt-card hidden overflow-hidden rounded-2xl md:block">
        <table className="w-full table-fixed border-collapse text-left">
          <thead>
            <tr className="pt-display border-b-[2.5px] border-[#0d4f20] bg-[#ff6fb0]/85 text-xs font-extrabold tracking-[0.06em] text-[#0d4f20] uppercase">
              <th scope="col" className="w-[34%] px-4 py-3.5">
                English Phrase
              </th>
              <th scope="col" className="w-[50%] px-4 py-3.5">
                Pronunciation &amp; Tamil
              </th>
              <th scope="col" className="w-[16%] px-4 py-3.5 text-right">
                Audio
              </th>
            </tr>
          </thead>
          <tbody className="divide-y-2 divide-[#0d4f20]/15 bg-[#fffaf0]">
            {phrases.map((phrase) => (
              <tr
                key={phrase.id}
                className="pt-anim-item align-top transition-colors hover:bg-[#fffdf4]"
              >
                <td className="px-4 py-4">
                  <div className="text-base font-extrabold text-[#0d4f20] break-words">
                    {phrase.english}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold text-[#0d4f20]/65">
                      #{phrase.position}
                    </span>
                    <span className="rounded-full border border-[#0d4f20]/40 bg-[#ff6fb0]/45 px-2 py-0.5 text-[11px] font-bold text-[#0d4f20]">
                      {phrase.category_name}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-4">
                  <div className="inline-block rounded-lg border-2 border-[#0d4f20] bg-[#ffd51f]/80 px-2.5 py-0.5 text-sm font-extrabold text-[#3b1d0a] break-words">
                    {phrase.pronunciation}
                  </div>
                  <div className="mt-1 text-xs font-medium text-[#0d4f20]/70 break-words">
                    {phrase.tamil}
                  </div>
                </td>
                <td className="px-4 py-4 text-right">
                  <AudioButton
                    id={`phrase-${phrase.id}`}
                    url={phrase.audio_url}
                    label={`Play phrase ${phrase.english}`}
                    activeId={activeId}
                    status={status}
                    errorId={errorId}
                    onToggle={onToggle}
                    compact
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-3" aria-label="Loading vocabulary">
      {[0, 1, 2, 3, 4].map((idx) => (
        <div
          key={idx}
          className="pt-card animate-pulse rounded-2xl p-4"
        >
          <div className="flex items-center justify-between gap-4">
            <div className="w-full space-y-2">
              <div className="h-4 w-36 rounded-full bg-[#c9f227]/60" />
              <div className="h-4 w-56 rounded-full bg-[#0d4f20]/15" />
              <div className="h-3 w-44 rounded-full bg-[#0d4f20]/10" />
            </div>
            <div className="h-9 w-20 shrink-0 rounded-full bg-[#ffd51f]/70" />
          </div>
        </div>
      ))}
    </div>
  );
}
