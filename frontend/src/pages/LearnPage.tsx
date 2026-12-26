import { useCallback, useEffect, useState } from "react";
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
import { useAudioPlayer } from "../hooks/useAudioPlayer";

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
    <div className="min-h-[100dvh] overflow-x-hidden bg-white">
      <header className="border-b border-[#EFEEEB] bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link
            to="/"
            className="inline-flex items-center gap-2.5 text-[15px] font-semibold tracking-[-0.02em] text-[#171717] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3784F4]"
          >
            <KolamAccent variant="mark" className="h-6 w-6" />
            <span>Everyday Tamil</span>
          </Link>

          <div
            role="group"
            aria-label="Playback speed"
            className="inline-flex items-center rounded-full border border-[#EAEAEA] bg-[#FBFAF9] p-1"
          >
            <button
              type="button"
              onClick={() => setPlaybackRate(1)}
              aria-pressed={playbackRate === 1}
              className={`pill-interactive rounded-full px-3 py-1.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3784F4] ${
                playbackRate === 1
                  ? "bg-white text-[#171717] shadow-[0_1px_3px_rgba(23,23,23,0.08)]"
                  : "text-[#848281] hover:text-[#343433]"
              }`}
            >
              Normal 1x
            </button>
            <button
              type="button"
              onClick={() => setPlaybackRate(0.75)}
              aria-pressed={playbackRate === 0.75}
              className={`pill-interactive rounded-full px-3 py-1.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3784F4] ${
                playbackRate === 0.75
                  ? "bg-white text-[#171717] shadow-[0_1px_3px_rgba(23,23,23,0.08)]"
                  : "text-[#848281] hover:text-[#343433]"
              }`}
            >
              Slow 0.75x
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-[-0.03em] text-[#171717] sm:text-3xl">
              50 Most Important
            </h1>
            <p className="mt-1 text-sm text-[#848281]">
              Spoken Tamil with syllable stress and real audio.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Vocabulary sections"
            className="inline-flex w-full rounded-full border border-[#EAEAEA] bg-[#F6F4EF] p-1 sm:w-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "words"}
              onClick={() => handleTabChange("words")}
              className={`pill-interactive flex-1 rounded-full px-4 py-2 text-sm font-medium sm:flex-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3784F4] ${
                activeTab === "words"
                  ? "bg-white text-[#171717] shadow-[0_1px_4px_rgba(23,23,23,0.08)]"
                  : "text-[#848281] hover:text-[#343433]"
              }`}
            >
              50 Words
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "phrases"}
              onClick={() => handleTabChange("phrases")}
              className={`pill-interactive flex-1 rounded-full px-4 py-2 text-sm font-medium sm:flex-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3784F4] ${
                activeTab === "phrases"
                  ? "bg-white text-[#171717] shadow-[0_1px_4px_rgba(23,23,23,0.08)]"
                  : "text-[#848281] hover:text-[#343433]"
              }`}
            >
              50 Phrases
            </button>
          </div>
        </div>

        <section aria-label="Search and filters" className="mt-6 space-y-3.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#848281]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search English or romanized Tamil (e.g. water, thanni)..."
              aria-label="Search words or phrases"
              maxLength={100}
              className="h-11 w-full rounded-full border border-[#EAEAEA] bg-[#FBFAF9] pl-10 pr-10 text-sm text-[#171717] placeholder:text-[#848281] focus:border-[#3784F4] focus:bg-white focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#848281] hover:bg-[#F2F0ED] hover:text-[#171717] focus-visible:outline-2 focus-visible:outline-[#3784F4]"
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
              className={`pill-interactive rounded-full border px-3.5 py-1.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3784F4] ${
                selectedCategory === ""
                  ? "border-[#343433] bg-[#343433] text-white"
                  : "border-[#EAEAEA] bg-[#F6F4EF] text-[#494440]"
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
                  className={`pill-interactive rounded-full border px-3.5 py-1.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3784F4] ${
                    active
                      ? "border-[#343433] bg-[#343433] text-white"
                      : "border-[#EAEAEA] bg-[#F6F4EF] text-[#494440]"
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
            className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EF4444]/30 bg-[#EF4444]/8 px-4 py-3 text-sm text-[#B91C1C]"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Could not load {activeTab}: {error}</span>
            </div>
            <button
              type="button"
              onClick={handleRetry}
              className="pill-interactive rounded-full border border-[#EF4444]/30 bg-white px-3.5 py-1.5 text-xs font-medium text-[#B91C1C] focus-visible:outline-2 focus-visible:outline-[#3784F4]"
            >
              Retry
            </button>
          </div>
        )}

        <section className="mt-6" aria-live="polite">
          {loading ? (
            <LoadingSkeleton />
          ) : !error && activeCount === 0 ? (
            <div className="rounded-2xl border border-[#EFEEEB] bg-[#FBFAF9] px-6 py-12 text-center">
              <p className="text-base font-medium text-[#343433]">
                No matching {activeTab} found
              </p>
              <p className="mt-1 text-sm text-[#848281]">
                Try a different English word, romanization, or category.
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="pill-interactive mt-4 rounded-full border border-[#EAEAEA] bg-white px-4 py-2 text-sm font-medium text-[#343433] focus-visible:outline-2 focus-visible:outline-[#3784F4]"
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
      {/* Mobile stacked cards */}
      <ul className="space-y-3 md:hidden">
        {words.map((word) => (
          <li
            key={word.id}
            className="panel-spring rounded-2xl border border-[#EFEEEB] bg-[#FBFAF9] p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-[#848281]">#{word.position}</span>
                  <span className="rounded-full bg-[#F2F0ED] px-2 py-0.5 text-[11px] font-medium text-[#494440]">
                    {word.category_name}
                  </span>
                </div>
                <h2 className="mt-1.5 text-base font-semibold text-[#171717] break-words">
                  {word.english}
                </h2>
                <p className="mt-1 text-lg font-medium text-[#343433] break-words">
                  {word.tamil}{" "}
                  <span className="text-sm font-normal text-[#848281]">/ {word.romanized}</span>
                </p>
                <p className="mt-1 font-mono text-[13px] font-medium text-[#494440]">
                  {word.pronunciation}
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

            <div className="mt-3.5 border-t border-[#EFEEEB] pt-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-medium text-[#171717] break-words">
                    {word.example_tamil}
                  </p>
                  <p className="text-[13px] text-[#494440] break-words">
                    {word.example_romanized}
                  </p>
                  <p className="text-[13px] text-[#848281] break-words">
                    {word.example_english}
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

      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-2xl border border-[#EFEEEB] bg-[#FBFAF9] md:block">
        <table className="w-full table-fixed border-collapse text-left">
          <thead>
            <tr className="border-b border-[#EFEEEB] bg-[#F6F4EF]/70 text-xs font-medium text-[#848281]">
              <th scope="col" className="w-[18%] px-4 py-3">
                English
              </th>
              <th scope="col" className="w-[22%] px-4 py-3">
                Tamil Word
              </th>
              <th scope="col" className="w-[24%] px-4 py-3">
                Pronunciation
              </th>
              <th scope="col" className="w-[36%] px-4 py-3">
                Example
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFEEEB] bg-white">
            {words.map((word) => (
              <tr key={word.id} className="align-top transition-colors hover:bg-[#FBFAF9]">
                <td className="px-4 py-4">
                  <div className="text-sm font-semibold text-[#171717] break-words">
                    {word.english}
                  </div>
                  <div className="mt-1 text-xs text-[#848281]">
                    #{word.position} · {word.category_name}
                  </div>
                </td>
                <td className="px-4 py-4">
                  <div className="text-base font-medium text-[#171717] break-words">
                    {word.tamil}
                  </div>
                  <div className="mt-0.5 text-sm text-[#848281] break-words">
                    {word.romanized}
                  </div>
                </td>
                <td className="px-4 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[13px] font-medium text-[#343433] break-words">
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
                      <p className="text-sm font-medium text-[#171717] break-words">
                        {word.example_tamil}
                      </p>
                      <p className="text-[13px] text-[#494440] break-words">
                        {word.example_romanized}
                      </p>
                      <p className="text-[13px] text-[#848281] break-words">
                        {word.example_english}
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
      {/* Mobile stacked cards */}
      <ul className="space-y-3 md:hidden">
        {phrases.map((phrase) => (
          <li
            key={phrase.id}
            className="panel-spring rounded-2xl border border-[#EFEEEB] bg-[#FBFAF9] p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-[#848281]">#{phrase.position}</span>
                  <span className="rounded-full bg-[#F2F0ED] px-2 py-0.5 text-[11px] font-medium text-[#494440]">
                    {phrase.category_name}
                  </span>
                </div>
                <h2 className="mt-1.5 text-base font-semibold text-[#171717] break-words">
                  {phrase.english}
                </h2>
                <p className="mt-1.5 text-base font-medium text-[#343433] break-words">
                  {phrase.tamil}
                </p>
                <p className="mt-0.5 font-mono text-[13px] text-[#494440] break-words">
                  {phrase.pronunciation}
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

      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-2xl border border-[#EFEEEB] bg-[#FBFAF9] md:block">
        <table className="w-full table-fixed border-collapse text-left">
          <thead>
            <tr className="border-b border-[#EFEEEB] bg-[#F6F4EF]/70 text-xs font-medium text-[#848281]">
              <th scope="col" className="w-[34%] px-4 py-3">
                English Phrase
              </th>
              <th scope="col" className="w-[50%] px-4 py-3">
                Tamil &amp; Pronunciation
              </th>
              <th scope="col" className="w-[16%] px-4 py-3 text-right">
                Audio
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFEEEB] bg-white">
            {phrases.map((phrase) => (
              <tr key={phrase.id} className="align-top transition-colors hover:bg-[#FBFAF9]">
                <td className="px-4 py-4">
                  <div className="text-sm font-semibold text-[#171717] break-words">
                    {phrase.english}
                  </div>
                  <div className="mt-1 text-xs text-[#848281]">
                    #{phrase.position} · {phrase.category_name}
                  </div>
                </td>
                <td className="px-4 py-4">
                  <div className="text-base font-medium text-[#171717] break-words">
                    {phrase.tamil}
                  </div>
                  <div className="mt-0.5 font-mono text-[13px] text-[#494440] break-words">
                    {phrase.pronunciation}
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
          className="animate-pulse rounded-2xl border border-[#EFEEEB] bg-[#FBFAF9] p-4"
        >
          <div className="flex items-center justify-between gap-4">
            <div className="w-full space-y-2">
              <div className="h-4 w-36 rounded-full bg-[#EAEAEA]" />
              <div className="h-4 w-56 rounded-full bg-[#EFEEEB]" />
              <div className="h-3 w-44 rounded-full bg-[#F2F0ED]" />
            </div>
            <div className="h-9 w-20 shrink-0 rounded-full bg-[#EAEAEA]" />
          </div>
        </div>
      ))}
    </div>
  );
}
