import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Check,
  Download,
  Languages,
  Loader2,
  Maximize2,
  NotebookPen,
  Plus,
  Search,
  Star,
  X,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import {
  fetchAllVocabulary,
  getCachedVocabulary,
  type Category,
  type Phrase,
  type Word,
} from "../api/client";
import { AudioButton } from "../components/AudioButton";
import { KolamAccent } from "../components/KolamAccent";
import {
  PronunciationGuideModal,
  ShowLocalModal,
  SuggestModal,
  type ShowLocalItem,
} from "../components/LearnModals";
import { NotesCard, TranslateCard } from "../components/LearnTools";
import { ScallopedBadge, StickerDaisy, TapeStrip } from "../components/PlayfulAccents";
import { useAudioPlayer } from "../hooks/useAudioPlayer";
import { useNotes } from "../hooks/useNotes";
import { useOfflineAudio } from "../hooks/useOfflineAudio";
import { usePageMeta } from "../hooks/usePageMeta";
import { usePinnedItems } from "../hooks/usePinnedItems";

type TabType = "words" | "phrases";
const PINNED_FILTER = "__pinned__";

function parseTab(raw: string | null): TabType {
  return raw === "phrases" ? "phrases" : "words";
}

export function LearnPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = parseTab(searchParams.get("tab"));

  const initialCache = useMemo(() => getCachedVocabulary(), []);

  const [categories, setCategories] = useState<Category[]>(() => initialCache?.categories ?? []);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [query, setQuery] = useState("");

  const [allWords, setAllWords] = useState<Word[]>(() => initialCache?.words ?? []);
  const [allPhrases, setAllPhrases] = useState<Phrase[]>(() => initialCache?.phrases ?? []);
  const [loading, setLoading] = useState(() => initialCache === null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [guideOpen, setGuideOpen] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [translateOpen, setTranslateOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [showLocalItem, setShowLocalItem] = useState<ShowLocalItem | null>(null);

  const { activeId, status, errorId, playbackRate, setPlaybackRate, togglePlay, stop } =
    useAudioPlayer();
  const { isPinned, togglePin } = usePinnedItems();
  const { notes, setNotes, appendNote, clearNotes } = useNotes();

  usePageMeta({
    title:
      activeTab === "phrases"
        ? "50 Most Important Spoken Tamil Phrases with Audio | Everyday Tamil"
        : "50 Most Important Spoken Tamil Words with Audio | Everyday Tamil",
    description:
      activeTab === "phrases"
        ? "Browse 50 everyday spoken Tamil phrases for autos, food, shopping, and daily life in Tamil Nadu—with English pronunciation and audio."
        : "Browse 50 essential spoken Tamil words with English pronunciation, example sentences, and normal/slow voice audio.",
    canonicalPath: "/learn",
  });

  useEffect(() => {
    const controller = new AbortController();
    const cached = getCachedVocabulary();
    if (!cached) {
      setLoading(true);
    }
    setError(null);

    fetchAllVocabulary(controller.signal)
      .then((snapshot) => {
        setCategories(snapshot.categories);
        setAllWords(snapshot.words);
        setAllPhrases(snapshot.phrases);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (!cached) {
          setError(err instanceof Error ? err.message : "Could not load vocabulary.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [reloadKey]);

  const allAudioUrls = useMemo(() => {
    const urls: string[] = [];
    for (const w of allWords) {
      if (w.word_audio_url) urls.push(w.word_audio_url);
      if (w.example_audio_url) urls.push(w.example_audio_url);
    }
    for (const p of allPhrases) {
      if (p.audio_url) urls.push(p.audio_url);
    }
    return urls;
  }, [allWords, allPhrases]);

  const { state: offlineState, progress: offlineProgress, downloadAll } = useOfflineAudio(allAudioUrls);

  const words = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = allWords.filter((w) => {
      if (selectedCategory === PINNED_FILTER && !isPinned(`word:${w.id}`)) return false;
      if (selectedCategory && selectedCategory !== PINNED_FILTER && w.category_slug !== selectedCategory) {
        return false;
      }
      if (!needle) return true;
      return (
        w.english.toLowerCase().includes(needle) ||
        w.romanized.toLowerCase().includes(needle) ||
        w.pronunciation.toLowerCase().includes(needle) ||
        w.tamil.includes(needle)
      );
    });
    return filtered.sort((a, b) => {
      const pa = isPinned(`word:${a.id}`) ? 0 : 1;
      const pb = isPinned(`word:${b.id}`) ? 0 : 1;
      if (pa !== pb) return pa - pb;
      return a.position - b.position;
    });
  }, [allWords, selectedCategory, query, isPinned]);

  const phrases = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = allPhrases.filter((p) => {
      if (selectedCategory === PINNED_FILTER && !isPinned(`phrase:${p.id}`)) return false;
      if (selectedCategory && selectedCategory !== PINNED_FILTER && p.category_slug !== selectedCategory) {
        return false;
      }
      if (!needle) return true;
      return (
        p.english.toLowerCase().includes(needle) ||
        p.pronunciation.toLowerCase().includes(needle) ||
        p.tamil.includes(needle)
      );
    });
    return filtered.sort((a, b) => {
      const pa = isPinned(`phrase:${a.id}`) ? 0 : 1;
      const pb = isPinned(`phrase:${b.id}`) ? 0 : 1;
      if (pa !== pb) return pa - pb;
      return a.position - b.position;
    });
  }, [allPhrases, selectedCategory, query, isPinned]);

  const tabPinnedCount = useMemo(() => {
    if (activeTab === "words") {
      return allWords.filter((w) => isPinned(`word:${w.id}`)).length;
    }
    return allPhrases.filter((p) => isPinned(`phrase:${p.id}`)).length;
  }, [activeTab, allWords, allPhrases, isPinned]);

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
  };

  const hasActiveFilters = selectedCategory !== "" || query.trim() !== "";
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

          {/* Right side top controls: + Suggest & Speed toggle */}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setSuggestOpen(true)}
              aria-label="Suggest a missing word or phrase"
              className="pt-display inline-flex cursor-pointer items-center gap-1 rounded-full border-[2.5px] border-[#0d4f20] bg-[#ff6fb0] px-3 py-1.5 text-[11px] font-extrabold tracking-[0.04em] text-[#0d4f20] uppercase shadow-[0_4px_0_#0d4f20] transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a] sm:px-3.5 sm:text-xs"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
              <span>Suggest</span>
            </button>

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
        </div>

        <div className="relative z-10 mx-auto mt-2 flex w-full max-w-6xl flex-col gap-4 px-4 sm:mt-4 sm:flex-row sm:items-end sm:justify-between sm:px-8">
          <div>
            <div className="flex items-center gap-2">
              <KolamAccent variant="mark" className="h-5 w-5" />
              <span className="pt-display text-xs font-extrabold tracking-[0.14em] text-[#0d4f20] uppercase">
                Spoken Tamil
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
        {/* Search, Utility Pills & Category Filters */}
        <section aria-label="Search and filters" className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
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

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setGuideOpen(true)}
                className="pt-display inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border-2 border-[#0d4f20] bg-[#fffdf4] px-4 text-xs font-extrabold tracking-[0.04em] text-[#0d4f20] uppercase shadow-[0_3px_0_#0d4f20] transition-transform hover:-translate-y-0.5 hover:bg-[#ffd51f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a]"
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>How to read</span>
              </button>

              {offlineState !== "unsupported" && (
                <button
                  type="button"
                  onClick={() => void downloadAll()}
                  disabled={offlineState === "downloading" || allAudioUrls.length === 0}
                  aria-live="polite"
                  className={`pt-display inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border-2 border-[#0d4f20] px-4 text-xs font-extrabold tracking-[0.04em] uppercase shadow-[0_3px_0_#0d4f20] transition-transform hover:-translate-y-0.5 disabled:cursor-default disabled:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a] ${
                    offlineState === "ready"
                      ? "bg-[#1f9e3c] text-[#fffaf0]"
                      : offlineState === "error"
                        ? "bg-[#ff6fb0] text-[#0d4f20]"
                        : "bg-[#56c6ff] text-[#0d4f20]"
                  }`}
                >
                  {offlineState === "downloading" ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>
                        Saving {offlineProgress.done}/{offlineProgress.total}
                      </span>
                    </>
                  ) : offlineState === "ready" ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Offline Ready</span>
                    </>
                  ) : offlineState === "error" ? (
                    <>
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Retry Offline Audio</span>
                    </>
                  ) : (
                    <>
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Save Audio Offline (~2 MB)</span>
                    </>
                  )}
                </button>
              )}
            </div>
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

            <button
              type="button"
              onClick={() => setSelectedCategory(PINNED_FILTER)}
              aria-pressed={selectedCategory === PINNED_FILTER}
              className={`pt-display inline-flex cursor-pointer items-center gap-1.5 rounded-full border-2 border-[#0d4f20] px-3.5 py-1.5 text-xs font-extrabold tracking-[0.04em] uppercase transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a] ${
                selectedCategory === PINNED_FILTER
                  ? "bg-[#ffd51f] text-[#3b1d0a] shadow-[0_3px_0_#3b1d0a]"
                  : "bg-[#fffdf4] text-[#0d4f20] shadow-[0_2px_0_#0d4f20] hover:-translate-y-0.5 hover:bg-[#ffd51f]/60"
              }`}
            >
              <Star
                className={`h-3 w-3 ${tabPinnedCount > 0 ? "fill-[#ff7a1a] text-[#3b1d0a]" : ""}`}
                aria-hidden="true"
              />
              <span>Pinned ({tabPinnedCount})</span>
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

          {/* Quick tools: Bilingual translator + personal notes */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setTranslateOpen((v) => !v)}
              aria-expanded={translateOpen}
              className={`pt-display inline-flex cursor-pointer items-center gap-1.5 rounded-full border-2 border-[#0d4f20] px-4 py-1.5 text-xs font-extrabold tracking-[0.04em] uppercase transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a] ${
                translateOpen
                  ? "bg-[#ffd51f] text-[#3b1d0a] shadow-[0_3px_0_#3b1d0a]"
                  : "bg-[#fffdf4] text-[#0d4f20] shadow-[0_2px_0_#0d4f20] hover:-translate-y-0.5 hover:bg-[#ffd51f]/60"
              }`}
            >
              <Languages className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Translate (EN ↔ TA)</span>
            </button>

            <button
              type="button"
              onClick={() => setNotesOpen((v) => !v)}
              aria-expanded={notesOpen}
              className={`pt-display inline-flex cursor-pointer items-center gap-1.5 rounded-full border-2 border-[#0d4f20] px-4 py-1.5 text-xs font-extrabold tracking-[0.04em] uppercase transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a] ${
                notesOpen
                  ? "bg-[#c9f227] text-[#0d4f20] shadow-[0_3px_0_#08391a]"
                  : "bg-[#fffdf4] text-[#0d4f20] shadow-[0_2px_0_#0d4f20] hover:-translate-y-0.5 hover:bg-[#c9f227]/60"
              }`}
            >
              <NotebookPen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>My Notes</span>
              {notes.trim().length > 0 && (
                <span
                  aria-label="has saved notes"
                  className="h-2 w-2 rounded-full bg-[#ff7a1a] ring-1 ring-[#0d4f20]"
                />
              )}
            </button>
          </div>

          {(translateOpen || notesOpen) && (
            <div
              className={`grid gap-4 pt-1 ${
                translateOpen && notesOpen ? "md:grid-cols-2" : "grid-cols-1"
              }`}
            >
              {translateOpen && (
                <TranslateCard
                  words={allWords}
                  phrases={allPhrases}
                  onSaveToNotes={(line) => {
                    appendNote(line);
                    setNotesOpen(true);
                  }}
                  onClose={() => setTranslateOpen(false)}
                />
              )}
              {notesOpen && (
                <NotesCard
                  notes={notes}
                  onChange={setNotes}
                  onClear={clearNotes}
                  onClose={() => setNotesOpen(false)}
                />
              )}
            </div>
          )}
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

        <section className="mt-6" aria-live="polite">
          {loading ? (
            <LoadingSkeleton />
          ) : !error && activeCount === 0 ? (
            <div className="pt-card rounded-2xl px-6 py-12 text-center">
              <p className="pt-display text-xl font-extrabold text-[#0d4f20] uppercase">
                {selectedCategory === PINNED_FILTER
                  ? `No pinned ${activeTab} yet`
                  : `No matching ${activeTab} found`}
              </p>
              <p className="mt-1.5 text-sm font-medium text-[#0d4f20]/80">
                {selectedCategory === PINNED_FILTER
                  ? "Tap the star on any word or phrase you use often to keep it at the top."
                  : "Try a different English word, romanization, or category."}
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
              isPinned={(id) => isPinned(`word:${id}`)}
              onTogglePin={(id) => togglePin(`word:${id}`)}
              onShowLocal={(word) =>
                setShowLocalItem({
                  id: `word-${word.id}`,
                  english: word.english,
                  pronunciation: word.pronunciation,
                  tamil: word.tamil,
                  romanized: word.romanized,
                  audioUrl: word.word_audio_url,
                  categoryName: word.category_name,
                  example: {
                    english: word.example_english,
                    romanized: word.example_romanized,
                    tamil: word.example_tamil,
                    audioUrl: word.example_audio_url,
                  },
                })
              }
            />
          ) : (
            <PhrasesView
              phrases={phrases}
              activeId={activeId}
              status={status}
              errorId={errorId}
              onToggle={togglePlay}
              isPinned={(id) => isPinned(`phrase:${id}`)}
              onTogglePin={(id) => togglePin(`phrase:${id}`)}
              onShowLocal={(phrase) =>
                setShowLocalItem({
                  id: `phrase-${phrase.id}`,
                  english: phrase.english,
                  pronunciation: phrase.pronunciation,
                  tamil: phrase.tamil,
                  audioUrl: phrase.audio_url,
                  categoryName: phrase.category_name,
                })
              }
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

      <PronunciationGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
      <SuggestModal
        open={suggestOpen}
        defaultKind={activeTab === "phrases" ? "phrase" : "word"}
        onClose={() => setSuggestOpen(false)}
      />
      <ShowLocalModal
        item={showLocalItem}
        onClose={() => setShowLocalItem(null)}
        activeId={activeId}
        status={status}
        errorId={errorId}
        onToggle={togglePlay}
      />
    </div>
  );
}

interface SharedAudioProps {
  activeId: string | null;
  status: "idle" | "loading" | "playing" | "error";
  errorId: string | null;
  onToggle: (id: string, url: string) => void;
  isPinned: (id: number) => boolean;
  onTogglePin: (id: number) => void;
}

function ItemActions({
  pinned,
  label,
  onTogglePin,
  onShowLocal,
}: {
  pinned: boolean;
  label: string;
  onTogglePin: () => void;
  onShowLocal: () => void;
}) {
  return (
    <div className="inline-flex items-center gap-1.5">
      <button
        type="button"
        onClick={onTogglePin}
        aria-pressed={pinned}
        aria-label={pinned ? `Unpin ${label}` : `Pin ${label}`}
        title={pinned ? "Pinned to top" : "Pin to top"}
        className={`cursor-pointer rounded-full border-2 border-[#0d4f20] p-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a] ${
          pinned ? "bg-[#ffd51f] text-[#3b1d0a]" : "bg-[#fffdf4] text-[#0d4f20]/70 hover:bg-[#ffd51f]/50"
        }`}
      >
        <Star className={`h-3.5 w-3.5 ${pinned ? "fill-[#ff7a1a]" : ""}`} aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={onShowLocal}
        aria-label={`Show ${label} full screen`}
        title="Show large Tamil card to a local"
        className="pt-display inline-flex cursor-pointer items-center gap-1 rounded-full border-2 border-[#0d4f20] bg-[#fffdf4] px-2.5 py-1 text-[11px] font-extrabold text-[#0d4f20] uppercase transition-colors hover:bg-[#c9f227] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a]"
      >
        <Maximize2 className="h-3 w-3" aria-hidden="true" />
        <span>Show</span>
      </button>
    </div>
  );
}

function WordsView({
  words,
  activeId,
  status,
  errorId,
  onToggle,
  isPinned,
  onTogglePin,
  onShowLocal,
}: SharedAudioProps & {
  words: Word[];
  onShowLocal: (word: Word) => void;
}) {
  return (
    <>
      {/* Mobile stacked paper cards with torn tape accent */}
      <ul className="space-y-4 md:hidden">
        {words.map((word, idx) => {
          const pinned = isPinned(word.id);
          return (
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

                <div className="flex shrink-0 flex-col items-end gap-2">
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
                  <ItemActions
                    pinned={pinned}
                    label={word.english}
                    onTogglePin={() => onTogglePin(word.id)}
                    onShowLocal={() => onShowLocal(word)}
                  />
                </div>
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
          );
        })}
      </ul>

      {/* Desktop bordered paper table */}
      <div className="pt-card hidden overflow-hidden rounded-2xl md:block">
        <table className="w-full table-fixed border-collapse text-left">
          <thead>
            <tr className="pt-display border-b-[2.5px] border-[#0d4f20] bg-[#c9f227] text-xs font-extrabold tracking-[0.06em] text-[#0d4f20] uppercase">
              <th scope="col" className="w-[20%] px-4 py-3.5">
                English
              </th>
              <th scope="col" className="w-[19%] px-4 py-3.5">
                Tamil Word
              </th>
              <th scope="col" className="w-[25%] px-4 py-3.5">
                Pronunciation
              </th>
              <th scope="col" className="w-[36%] px-4 py-3.5">
                Example
              </th>
            </tr>
          </thead>
          <tbody className="divide-y-2 divide-[#0d4f20]/15 bg-[#fffaf0]">
            {words.map((word) => {
              const pinned = isPinned(word.id);
              return (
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
                    <div className="mt-2.5">
                      <ItemActions
                        pinned={pinned}
                        label={word.english}
                        onTogglePin={() => onTogglePin(word.id)}
                        onShowLocal={() => onShowLocal(word)}
                      />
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
              );
            })}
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
  isPinned,
  onTogglePin,
  onShowLocal,
}: SharedAudioProps & {
  phrases: Phrase[];
  onShowLocal: (phrase: Phrase) => void;
}) {
  return (
    <>
      {/* Mobile stacked paper cards with torn tape accent */}
      <ul className="space-y-4 md:hidden">
        {phrases.map((phrase, idx) => {
          const pinned = isPinned(phrase.id);
          return (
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

                <div className="flex shrink-0 flex-col items-end gap-2">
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
                  <ItemActions
                    pinned={pinned}
                    label={phrase.english}
                    onTogglePin={() => onTogglePin(phrase.id)}
                    onShowLocal={() => onShowLocal(phrase)}
                  />
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {/* Desktop bordered paper table */}
      <div className="pt-card hidden overflow-hidden rounded-2xl md:block">
        <table className="w-full table-fixed border-collapse text-left">
          <thead>
            <tr className="pt-display border-b-[2.5px] border-[#0d4f20] bg-[#ff6fb0]/85 text-xs font-extrabold tracking-[0.06em] text-[#0d4f20] uppercase">
              <th scope="col" className="w-[34%] px-4 py-3.5">
                English Phrase
              </th>
              <th scope="col" className="w-[46%] px-4 py-3.5">
                Pronunciation &amp; Tamil
              </th>
              <th scope="col" className="w-[20%] px-4 py-3.5 text-right">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y-2 divide-[#0d4f20]/15 bg-[#fffaf0]">
            {phrases.map((phrase) => {
              const pinned = isPinned(phrase.id);
              return (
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
                    <div className="inline-flex flex-col items-end gap-2">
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
                      <ItemActions
                        pinned={pinned}
                        label={phrase.english}
                        onTogglePin={() => onTogglePin(phrase.id)}
                        onShowLocal={() => onShowLocal(phrase)}
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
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
