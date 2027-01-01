import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeftRight,
  BookmarkPlus,
  Check,
  Copy,
  Loader2,
  Maximize2,
  MessageCircle,
  Mic,
  RotateCcw,
  Square,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import {
  resolveApiUrl,
  synthesizeTamilAudio,
  translateText,
  type Phrase,
  type TranslateDirection,
  type TranslateResponse,
  type Word,
} from "../api/client";

function normalizeLookup(s: string): string {
  return s
    .toLowerCase()
    .replace(/[.,!?;:'"()[\]]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function compactHyphens(s: string): string {
  return s.toLowerCase().replace(/-/g, "");
}

interface BrowserSpeechRecognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as Window & {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

interface TranslateCardProps {
  words: Word[];
  phrases: Phrase[];
  autoFocus?: boolean;
  onSaveToNotes: (line: string) => void;
}

export function TranslateCard({ words, phrases, autoFocus = false, onSaveToNotes }: TranslateCardProps) {
  const [direction, setDirection] = useState<TranslateDirection>("en-to-ta");
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<TranslateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [savedNote, setSavedNote] = useState(false);
  const [showOpen, setShowOpen] = useState(false);
  const [resultAudioUrl, setResultAudioUrl] = useState<string | null>(null);
  const [resultFromPhrasebook, setResultFromPhrasebook] = useState(false);
  const [listening, setListening] = useState(false);
  const [audioState, setAudioState] = useState<"idle" | "loading" | "playing" | "error">("idle");
  const abortRef = useRef<AbortController | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ttsCacheRef = useRef<Map<string, string>>(new Map());
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const speechSupported = useMemo(() => getSpeechRecognitionCtor() !== null, []);

  const stopTts = () => {
    ttsAbortRef.current?.abort();
    ttsAbortRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setAudioState("idle");
  };

  useEffect(() => {
    if (autoFocus) {
      textareaRef.current?.focus();
    }
  }, [autoFocus]);

  useEffect(() => {
    const cache = ttsCacheRef.current;
    return () => {
      recognitionRef.current?.abort();
      ttsAbortRef.current?.abort();
      audioRef.current?.pause();
      for (const url of cache.values()) {
        URL.revokeObjectURL(url);
      }
      cache.clear();
    };
  }, []);

  const stopSpeech = () => {
    recognitionRef.current?.stop();
    setListening(false);
  };

  const toggleSpeech = () => {
    if (listening) {
      stopSpeech();
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    recognitionRef.current?.abort();
    const rec = new Ctor();
    rec.lang = direction === "en-to-ta" ? "en-IN" : "ta-IN";
    rec.continuous = false;
    rec.interimResults = true;

    rec.onresult = (ev) => {
      let transcript = "";
      for (let i = 0; i < ev.results.length; i++) {
        transcript += ev.results[i][0].transcript;
      }
      setInput(transcript.trimStart().slice(0, 300));
    };
    rec.onerror = (ev) => {
      setListening(false);
      if (ev.error === "aborted") return;
      if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
        setError("Microphone permission blocked. Allow mic access in browser settings.");
        return;
      }
      if (ev.error === "no-speech") {
        setError("Didn't catch any speech. Try again closer to the mic.");
        return;
      }
      setError(`Voice input unavailable (${ev.error}).`);
    };
    rec.onend = () => {
      setListening(false);
    };

    try {
      setError(null);
      setListening(true);
      recognitionRef.current = rec;
      rec.start();
    } catch {
      setListening(false);
      setError("Could not start voice input on this browser.");
    }
  };

  useEffect(() => {
    if (!showOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showOpen]);

  const localMatches = useMemo(() => {
    const q = input.trim().toLowerCase();
    const compactQ = compactHyphens(q);
    if (q.length < 2) return [];
    const matches: Array<{ id: string; primary: string; secondary: string; tamil: string }> = [];
    for (const p of phrases) {
      if (
        p.english.toLowerCase().includes(q) ||
        compactHyphens(p.pronunciation).includes(compactQ) ||
        p.tamil.includes(input.trim())
      ) {
        matches.push({
          id: `p-${p.id}`,
          primary: direction === "en-to-ta" ? p.pronunciation : p.english,
          secondary: direction === "en-to-ta" ? p.english : p.pronunciation,
          tamil: p.tamil,
        });
      }
      if (matches.length >= 2) return matches;
    }
    for (const w of words) {
      if (
        w.english.toLowerCase().includes(q) ||
        compactHyphens(w.romanized).includes(compactQ) ||
        compactHyphens(w.pronunciation).includes(compactQ) ||
        w.tamil.includes(input.trim())
      ) {
        matches.push({
          id: `w-${w.id}`,
          primary: direction === "en-to-ta" ? w.pronunciation : w.english,
          secondary: direction === "en-to-ta" ? `${w.english} · ${w.romanized}` : w.romanized,
          tamil: w.tamil,
        });
      }
      if (matches.length >= 2) break;
    }
    return matches;
  }, [input, words, phrases, direction]);

  const findExactPhrasebookMatch = (trimmed: string, dir: TranslateDirection): { res: TranslateResponse; audioUrl: string } | null => {
    const norm = normalizeLookup(trimmed);
    const compact = compactHyphens(norm);
    if (!norm) return null;

    if (dir === "en-to-ta") {
      const p = phrases.find((item) => normalizeLookup(item.english) === norm);
      if (p) {
        return {
          res: { translated_text: p.tamil, romanized: p.pronunciation, direction: dir, cached: true },
          audioUrl: resolveApiUrl(p.audio_url),
        };
      }
      const w = words.find((item) => normalizeLookup(item.english) === norm);
      if (w) {
        return {
          res: { translated_text: w.tamil, romanized: w.pronunciation, direction: dir, cached: true },
          audioUrl: resolveApiUrl(w.word_audio_url),
        };
      }
      return null;
    }

    const p = phrases.find(
      (item) =>
        normalizeLookup(item.tamil) === norm ||
        compactHyphens(normalizeLookup(item.pronunciation)) === compact,
    );
    if (p) {
      return {
        res: { translated_text: p.english, romanized: p.pronunciation, direction: dir, cached: true },
        audioUrl: resolveApiUrl(p.audio_url),
      };
    }
    const w = words.find(
      (item) =>
        normalizeLookup(item.tamil) === norm ||
        compactHyphens(normalizeLookup(item.romanized)) === compact ||
        compactHyphens(normalizeLookup(item.pronunciation)) === compact,
    );
    if (w) {
      return {
        res: { translated_text: w.english, romanized: w.pronunciation, direction: dir, cached: true },
        audioUrl: resolveApiUrl(w.word_audio_url),
      };
    }
    return null;
  };

  const handleSwap = () => {
    stopSpeech();
    stopTts();
    const nextDir: TranslateDirection = direction === "en-to-ta" ? "ta-to-en" : "en-to-ta";
    setDirection(nextDir);
    if (result?.translated_text) {
      setInput(result.translated_text);
    }
    setResult(null);
    setResultAudioUrl(null);
    setResultFromPhrasebook(false);
    setShowOpen(false);
    setError(null);
  };

  const runTranslate = async () => {
    const trimmed = input.trim();
    if (!trimmed) return;
    stopTts();
    abortRef.current?.abort();

    setError(null);
    setCopied(false);
    setSavedNote(false);
    setShowOpen(false);

    // Serve exact curated phrasebook matches immediately with pre-generated MP3 audio.
    const exact = findExactPhrasebookMatch(trimmed, direction);
    if (exact) {
      setLoading(false);
      setResult(exact.res);
      setResultAudioUrl(exact.audioUrl);
      setResultFromPhrasebook(true);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setResultAudioUrl(null);
    setResultFromPhrasebook(false);
    try {
      const res = await translateText(trimmed, direction, controller.signal);
      setResult(res);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Could not translate right now.");
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runTranslate();
  };

  const handleCopy = async () => {
    if (!result) return;
    const text = result.romanized
      ? `${result.romanized} (${result.translated_text})`
      : result.translated_text;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure in insecure contexts.
    }
  };

  const tamilForAudio = useMemo(() => {
    if (!result) return "";
    const candidate = direction === "en-to-ta" ? result.translated_text : input.trim();
    return /[\u0B80-\u0BFF]/.test(candidate) ? candidate.trim() : "";
  }, [result, direction, input]);

  const handleToggleAudio = async () => {
    if (!tamilForAudio && !resultAudioUrl) return;
    if (audioState === "playing" || audioState === "loading") {
      stopTts();
      return;
    }

    let playUrl = resultAudioUrl;
    if (!playUrl) {
      playUrl = ttsCacheRef.current.get(tamilForAudio) ?? null;
      if (!playUrl) {
        const controller = new AbortController();
        ttsAbortRef.current = controller;
        setAudioState("loading");
        try {
          const blob = await synthesizeTamilAudio(tamilForAudio, controller.signal);
          playUrl = URL.createObjectURL(blob);
          ttsCacheRef.current.set(tamilForAudio, playUrl);
        } catch (err: unknown) {
          if (err instanceof DOMException && err.name === "AbortError") return;
          setAudioState("error");
          return;
        }
      }
    }

    const audio = audioRef.current ?? new Audio();
    audioRef.current = audio;
    audio.src = playUrl;
    audio.onplaying = () => setAudioState("playing");
    audio.onended = () => setAudioState("idle");
    audio.onerror = () => setAudioState("error");
    try {
      await audio.play();
    } catch {
      setAudioState("error");
    }
  };

  const handleAddNote = () => {
    if (!result) return;
    const trimmed = input.trim();
    const formatted =
      direction === "en-to-ta"
        ? `${trimmed} -> ${result.romanized ? `${result.romanized} / ` : ""}${result.translated_text}`
        : `${trimmed} -> ${result.translated_text}`;
    onSaveToNotes(formatted);
    setSavedNote(true);
    setTimeout(() => setSavedNote(false), 1800);
  };

  return (
    <section
      id="try-this"
      aria-labelledby="try-this-heading"
      className="pt-card pt-grainy relative rounded-2xl bg-[#fffdf4] p-4 sm:p-5"
    >
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-[#0d4f20] bg-[#ffd51f]">
              <MessageCircle className="h-3.5 w-3.5 text-[#3b1d0a]" aria-hidden="true" />
            </span>
            <h2
              id="try-this-heading"
              className="pt-display text-base font-extrabold tracking-[0.02em] text-[#0d4f20] uppercase sm:text-lg"
            >
              Don&apos;t know how to say it in Tamil? Try this
            </h2>
          </div>
          <p className="mt-1 text-xs font-medium text-[#0d4f20]/75 sm:text-sm">
            {speechSupported
              ? "Click the mic to speak or type in English — get natural spoken Tamil you can Listen, Read or Show."
              : "Type what you need to say in English — get natural spoken Tamil you can Listen, Read or Show."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-full border-2 border-[#0d4f20] bg-[#fffaf0] p-0.5">
            <button
              type="button"
              onClick={() => {
                stopSpeech();
                stopTts();
                setDirection("en-to-ta");
                setResult(null);
                setError(null);
              }}
              className={`pt-display cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-extrabold uppercase transition-colors ${
                direction === "en-to-ta" ? "bg-[#ffd51f] text-[#3b1d0a]" : "text-[#0d4f20]/75"
              }`}
            >
              English → Tamil
            </button>
            <button
              type="button"
              onClick={() => {
                stopSpeech();
                stopTts();
                setDirection("ta-to-en");
                setResult(null);
                setError(null);
              }}
              className={`pt-display cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-extrabold uppercase transition-colors ${
                direction === "ta-to-en" ? "bg-[#c9f227] text-[#0d4f20]" : "text-[#0d4f20]/75"
              }`}
            >
              Tamil → English
            </button>
          </div>
          <button
            type="button"
            onClick={handleSwap}
            aria-label="Swap translation direction"
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border-2 border-[#0d4f20] bg-[#fffaf0] px-2.5 py-1 text-[11px] font-extrabold text-[#0d4f20] hover:bg-[#c9f227]/60 focus-visible:outline-2 focus-visible:outline-[#3b1d0a]"
          >
            <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
            <span>Swap</span>
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-3 space-y-2.5">
        <div className="relative">
          <textarea
            ref={textareaRef}
            rows={2}
            maxLength={300}
            enterKeyHint="send"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void runTranslate();
              }
            }}
            placeholder={
              direction === "en-to-ta"
                ? "e.g. Can I get brinjal, potato, onions and a small discount?"
                : "Paste Tamil script or Tanglish (e.g. வணக்கம் or saapteengala)..."
            }
            aria-label="What do you want to say"
            className={`w-full resize-none rounded-xl border-2 border-[#0d4f20] bg-white py-3 pl-3.5 text-sm font-semibold text-[#0d4f20] placeholder:font-medium placeholder:text-[#0d4f20]/50 focus:outline-3 focus:outline-offset-2 focus:outline-[#ffd51f] ${
              speechSupported ? "pr-14" : "pr-3.5"
            }`}
          />

          {speechSupported && (
            <button
              type="button"
              onClick={toggleSpeech}
              aria-pressed={listening}
              aria-label={listening ? "Stop voice input" : `Speak ${direction === "en-to-ta" ? "English" : "Tamil"}`}
              title={listening ? "Stop listening" : `Speak ${direction === "en-to-ta" ? "English" : "Tamil"}`}
              className={`absolute right-3 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-2 border-[#0d4f20] shadow-[0_2px_0_#0d4f20] transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a] ${
                listening
                  ? "animate-pulse bg-[#ff6fb0] text-[#0d4f20]"
                  : "bg-[#c9f227] text-[#0d4f20] hover:bg-[#ffd51f]"
              }`}
            >
              {listening ? (
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              ) : (
                <Mic className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-[#0d4f20]/65">
            {input.length}/300 · {listening ? "Listening..." : "Spoken Chennai Tamil"}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {input && (
              <button
                type="button"
                onClick={() => {
                  stopSpeech();
                  stopTts();
                  setInput("");
                  setResult(null);
                  setResultAudioUrl(null);
                  setResultFromPhrasebook(false);
                  setShowOpen(false);
                  setError(null);
                }}
                className="cursor-pointer rounded-full border-2 border-[#0d4f20] bg-[#fffaf0] px-3 py-1 text-xs font-extrabold text-[#0d4f20] hover:bg-[#ffd51f]/50"
              >
                Clear
              </button>
            )}
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="pt-btn inline-flex items-center gap-1.5 px-4 py-1.5 text-xs disabled:opacity-60"
            >
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              <span>
                {loading
                  ? "Translating..."
                  : direction === "en-to-ta"
                    ? "Say in Tamil"
                    : "Translate"}
              </span>
            </button>
          </div>
        </div>
      </form>

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-xl border-2 border-[#3b1d0a] bg-[#ff6fb0]/25 px-3 py-2 text-xs font-bold text-[#3b1d0a]"
        >
          {error}
        </p>
      )}

      {result && (
        <div className="mt-3 rounded-xl border-2 border-[#0d4f20] bg-white p-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              {direction === "en-to-ta" ? (
                <div className="space-y-1.5">
                  {result.romanized && (
                    <div className="inline-block rounded-lg border-2 border-[#0d4f20] bg-[#ffd51f] px-3 py-1 text-base font-extrabold text-[#3b1d0a] break-words sm:text-lg">
                      {result.romanized}
                    </div>
                  )}
                  <p className="text-sm font-semibold text-[#0d4f20]/85 break-words sm:text-base">
                    {result.translated_text}
                  </p>
                  {resultFromPhrasebook && (
                    <span className="inline-block rounded-full border border-[#0d4f20]/30 bg-[#c9f227]/60 px-2 py-0.5 text-[10px] font-extrabold tracking-[0.04em] text-[#0d4f20] uppercase">
                      From phrasebook · Instant audio
                    </span>
                  )}
                </div>
              ) : (
                <div className="space-y-1">
                  <p className="text-base font-extrabold text-[#0d4f20] break-words sm:text-lg">
                    {result.translated_text}
                  </p>
                  {result.romanized && (
                    <p className="text-xs font-semibold text-[#7c3510] break-words">
                      Pronunciation: {result.romanized}
                    </p>
                  )}
                </div>
              )}
            </div>

            {tamilForAudio && (
              <div className="flex shrink-0 flex-col items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleToggleAudio()}
                  aria-pressed={audioState === "playing"}
                  aria-label={
                    audioState === "playing"
                      ? "Stop Tamil audio"
                      : audioState === "error"
                        ? "Retry Tamil audio"
                        : "Listen to Tamil pronunciation"
                  }
                  title={
                    audioState === "error"
                      ? "Audio failed — tap to retry"
                      : audioState === "playing"
                        ? "Stop audio"
                        : "Listen in Tamil"
                  }
                  className={`inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-[#0d4f20] shadow-[0_3px_0_#0d4f20] transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a] ${
                    audioState === "playing"
                      ? "bg-[#1f9e3c] text-[#fffaf0]"
                      : audioState === "loading"
                        ? "bg-[#56c6ff] text-[#0d4f20]"
                        : audioState === "error"
                          ? "bg-[#ff6fb0] text-[#3b1d0a]"
                          : "bg-[#ffd51f] text-[#0d4f20] hover:-translate-y-0.5 hover:bg-[#c9f227]"
                  }`}
                >
                  {audioState === "loading" ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : audioState === "playing" ? (
                    <span className="inline-flex h-3.5 items-end gap-0.5" aria-hidden="true">
                      <span className="eq-bar h-2.5 w-0.5 rounded-full bg-[#fffaf0]" />
                      <span className="eq-bar eq-bar-2 h-3.5 w-0.5 rounded-full bg-[#fffaf0]" />
                      <span className="eq-bar eq-bar-3 h-2 w-0.5 rounded-full bg-[#fffaf0]" />
                    </span>
                  ) : audioState === "error" ? (
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-5 w-5" aria-hidden="true" />
                  )}
                </button>
                <span className="max-w-[74px] text-center text-[10px] leading-tight font-bold text-[#0d4f20]/70">
                  {audioState === "loading"
                    ? "Loading..."
                    : audioState === "playing"
                      ? "Playing"
                      : audioState === "error"
                        ? "Tap to retry"
                        : "Click here to listen"}
                </span>
              </div>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-dashed border-[#0d4f20]/20 pt-2.5">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border-2 border-[#0d4f20] bg-[#fffaf0] px-3 py-1 text-[11px] font-extrabold text-[#0d4f20] hover:bg-[#c9f227]/60"
            >
              {copied ? <Check className="h-3 w-3" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowOpen(true)}
              aria-haspopup="dialog"
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border-2 border-[#0d4f20] bg-[#ffd51f] px-3 py-1 text-[11px] font-extrabold text-[#3b1d0a] hover:bg-[#c9f227]"
            >
              <Maximize2 className="h-3 w-3" aria-hidden="true" />
              <span>Show</span>
            </button>
            <button
              type="button"
              onClick={handleAddNote}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border-2 border-[#0d4f20] bg-[#c9f227] px-3 py-1 text-[11px] font-extrabold text-[#0d4f20] hover:bg-[#ffd51f]"
            >
              {savedNote ? (
                <Check className="h-3 w-3" aria-hidden="true" />
              ) : (
                <BookmarkPlus className="h-3 w-3" aria-hidden="true" />
              )}
              <span>{savedNote ? "Saved to Notes" : "+ Save to Notes"}</span>
            </button>
          </div>
        </div>
      )}

      {showOpen &&
        result &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="translate-show-title"
            onClick={() => setShowOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d4f20]/70 p-4 backdrop-blur-xs"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="pt-card relative max-h-[90dvh] w-full max-w-xl overflow-y-auto overscroll-contain rounded-3xl bg-[#fffaf0] p-5 text-center shadow-[0_10px_0_#0d4f20] sm:p-8"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="rounded-full border-2 border-[#0d4f20] bg-[#c9f227] px-3 py-1 text-xs font-extrabold tracking-[0.05em] text-[#0d4f20] uppercase">
                  Show Local
                </span>
                <button
                  type="button"
                  onClick={() => setShowOpen(false)}
                  aria-label="Close Show card"
                  className="cursor-pointer rounded-full border-2 border-[#0d4f20] bg-[#fffdf4] p-2 text-[#0d4f20] shadow-[0_3px_0_#0d4f20] transition-transform hover:-translate-y-0.5 hover:bg-[#ffd51f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="mt-6 rounded-2xl border-[2.5px] border-[#0d4f20] bg-white px-4 py-6 sm:px-6 sm:py-8">
                {result.romanized && (
                  <div className="inline-block rounded-xl border-2 border-[#0d4f20] bg-[#ffd51f] px-4 py-1.5 text-[clamp(22px,5.5vw,34px)] font-extrabold leading-tight text-[#3b1d0a] break-words">
                    {result.romanized}
                  </div>
                )}
                <h2
                  id="translate-show-title"
                  className="mt-3 text-xl font-extrabold text-[#0d4f20] break-words sm:text-2xl"
                >
                  {direction === "en-to-ta" ? input.trim() : result.translated_text}
                </h2>
              </div>

              <p className="mt-4 text-lg font-semibold text-[#0d4f20]/85 break-words sm:text-xl">
                {direction === "en-to-ta" ? result.translated_text : input.trim()}
              </p>

              {(tamilForAudio || resultAudioUrl) && (
                <div className="mt-5 flex justify-center">
                  <button
                    type="button"
                    onClick={() => void handleToggleAudio()}
                    className="pt-btn inline-flex items-center gap-2 px-5 py-2.5 text-sm font-extrabold"
                  >
                    {audioState === "loading" ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Volume2 className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>{audioState === "playing" ? "Stop Audio" : "Play Audio"}</span>
                  </button>
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}

      {!resultFromPhrasebook && localMatches.length > 0 && (
        <div className="mt-3 space-y-1.5 border-t-2 border-dashed border-[#0d4f20]/15 pt-2.5">
          <p className="text-[11px] font-extrabold tracking-[0.05em] text-[#7c3510] uppercase">
            Instant match from Everyday Tamil
          </p>
          {localMatches.map((m) => (
            <div
              key={m.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#0d4f20]/30 bg-[#fffaf0] px-3 py-1.5 text-xs"
            >
              <div>
                <span className="font-extrabold text-[#0d4f20]">{m.primary}</span>{" "}
                <span className="font-medium text-[#0d4f20]/70">({m.secondary})</span>
              </div>
              <span className="font-medium text-[#0d4f20]/75">{m.tamil}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

interface NotesCardProps {
  notes: string;
  onChange: (value: string) => void;
  onClear: () => void;
  onClose: () => void;
}

export function NotesCard({ notes, onChange, onClear, onClose }: NotesCardProps) {
  return (
    <section
      aria-label="Personal Tamil notes"
      className="pt-card rounded-2xl bg-[#fffaf0] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="pt-display text-sm font-extrabold tracking-[0.04em] text-[#0d4f20] uppercase">
            My Notes
          </h2>
          <span className="rounded-full border border-[#0d4f20]/40 bg-[#c9f227]/60 px-2.5 py-0.5 text-[11px] font-bold text-[#0d4f20]">
            Saved on this device
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {notes.trim().length > 0 && (
            <button
              type="button"
              onClick={onClear}
              aria-label="Clear all personal notes"
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border-2 border-[#0d4f20] bg-[#fffdf4] px-2.5 py-1 text-[11px] font-extrabold text-[#0d4f20] hover:bg-[#ff6fb0]/40"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
              <span>Clear</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close personal notes"
            className="cursor-pointer rounded-full border-2 border-[#0d4f20] bg-[#fffdf4] p-1 text-[#0d4f20] hover:bg-[#ffd51f]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <textarea
        rows={5}
        value={notes}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Jot anything useful here — auto fare, flat address, owner name, new Tamil words you picked up..."
        aria-label="Your personal notes"
        className="mt-3 w-full rounded-xl border-2 border-[#0d4f20] bg-white px-3.5 py-2.5 text-sm font-medium leading-relaxed text-[#0d4f20] placeholder:text-[#0d4f20]/50 focus:outline-3 focus:outline-offset-2 focus:outline-[#ffd51f]"
      />

      <p className="mt-1.5 text-[11px] font-semibold text-[#0d4f20]/65">
        Auto-saved offline in your browser ({notes.length} chars). No account needed.
      </p>
    </section>
  );
}
