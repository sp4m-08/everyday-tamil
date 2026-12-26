import { useEffect, useState, type FormEvent } from "react";
import { Check, Loader2, X } from "lucide-react";
import { submitSuggestion } from "../api/client";
import { AudioButton } from "./AudioButton";
import { KolamAccent } from "./KolamAccent";

export interface ShowLocalItem {
  id: string;
  english: string;
  pronunciation: string;
  tamil: string;
  romanized?: string;
  audioUrl: string;
  categoryName: string;
  example?: {
    english: string;
    romanized: string;
    tamil: string;
    audioUrl: string;
  };
}

interface ShowLocalModalProps {
  item: ShowLocalItem | null;
  onClose: () => void;
  activeId: string | null;
  status: "idle" | "loading" | "playing" | "error";
  errorId: string | null;
  onToggle: (id: string, url: string) => void;
}

export function ShowLocalModal({
  item,
  onClose,
  activeId,
  status,
  errorId,
  onToggle,
}: ShowLocalModalProps) {
  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="show-local-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d4f20]/70 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="pt-card relative max-h-[90dvh] w-full max-w-xl overflow-y-auto overscroll-contain rounded-3xl bg-[#fffaf0] p-5 text-center shadow-[0_10px_0_#0d4f20] sm:p-8"
      >
        <div className="flex items-center justify-between gap-3">
          <span className="rounded-full border-2 border-[#0d4f20] bg-[#c9f227] px-3 py-1 text-xs font-extrabold tracking-[0.05em] text-[#0d4f20] uppercase">
            Show Local · {item.categoryName}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Show Local card"
            className="cursor-pointer rounded-full border-2 border-[#0d4f20] bg-[#fffdf4] p-2 text-[#0d4f20] shadow-[0_3px_0_#0d4f20] transition-transform hover:-translate-y-0.5 hover:bg-[#ffd51f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Giant Tamil script for auto driver / shopkeeper to read immediately */}
        <div className="mt-6 rounded-2xl border-[2.5px] border-[#0d4f20] bg-white px-4 py-6 sm:px-6 sm:py-8">
          <p className="text-[clamp(28px,7vw,48px)] font-bold leading-snug text-[#0d4f20] break-words">
            {item.tamil}
          </p>
        </div>

        {/* Clear English + highlighted pronunciation for the user */}
        <div className="mt-5 space-y-2">
          <h2 id="show-local-title" className="text-xl font-extrabold text-[#0d4f20] sm:text-2xl">
            {item.english}
          </h2>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="rounded-lg border-2 border-[#0d4f20] bg-[#ffd51f] px-3 py-1 text-base font-extrabold text-[#3b1d0a]">
              {item.pronunciation}
            </span>
            {item.romanized && (
              <span className="text-sm font-bold text-[#7c3510]">
                ({item.romanized})
              </span>
            )}
          </div>
        </div>

        <div className="mt-5 flex justify-center">
          <AudioButton
            id={`modal-${item.id}`}
            url={item.audioUrl}
            label={`Play pronunciation for ${item.english}`}
            activeId={activeId}
            status={status}
            errorId={errorId}
            onToggle={onToggle}
            idleText="Play Audio"
          />
        </div>

        {item.example && (
          <div className="mt-6 border-t-2 border-dashed border-[#0d4f20]/20 pt-4 text-left">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs font-extrabold tracking-[0.06em] text-[#7c3510] uppercase">
                  Example sentence
                </p>
                <p className="text-sm font-bold text-[#0d4f20]">{item.example.english}</p>
                <p className="text-xs font-semibold text-[#3b1d0a]">{item.example.romanized}</p>
                <p className="text-xs text-[#0d4f20]/70">{item.example.tamil}</p>
              </div>
              <AudioButton
                id={`modal-ex-${item.id}`}
                url={item.example.audioUrl}
                label={`Play example sentence for ${item.english}`}
                activeId={activeId}
                status={status}
                errorId={errorId}
                onToggle={onToggle}
                compact
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface PronunciationGuideModalProps {
  open: boolean;
  onClose: () => void;
}

const GUIDE_RULES = [
  { token: "CAPS", meaning: "Stressed syllable", example: "va-NAK-kam, THAN-nee" },
  { token: "aa / ee / oo", meaning: "Long vowels (hold slightly)", example: "saap-TEEN-ga-laa?" },
  { token: "th", meaning: "Soft dental t (tongue on teeth)", example: "thanni, theriyum" },
  { token: "t / d", meaning: "Retroflex t/d (curled tongue)", example: "saappadu, auto" },
  { token: "zh → l", meaning: "Retroflex r/l (say as soft \"l\" if tricky)", example: "pazham → palam, vazhthukal → valthukal" },
  { token: "-nga", meaning: "Polite \"neenga\" (you) ending", example: "kudunga, vaanga" },
];

export function PronunciationGuideModal({ open, onClose }: PronunciationGuideModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d4f20]/70 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="pt-card relative max-h-[90dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-3xl bg-[#fffaf0] p-5 shadow-[0_10px_0_#0d4f20] sm:p-7"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <KolamAccent variant="mark" className="h-5 w-5 shrink-0" />
            <div>
              <h2 id="guide-title" className="pt-display text-xl font-extrabold text-[#0d4f20] uppercase">
                How to Read Pronunciation
              </h2>
              <p className="text-xs font-semibold text-[#7c3510]">
                Everyday spoken Tamil Nadu speech · polite neenga form
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close pronunciation guide"
            className="cursor-pointer rounded-full border-2 border-[#0d4f20] bg-[#fffdf4] p-2 text-[#0d4f20] shadow-[0_3px_0_#0d4f20] hover:bg-[#ffd51f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <ul className="mt-4 divide-y-2 divide-[#0d4f20]/10 rounded-2xl border-2 border-[#0d4f20] bg-[#fffdf4] px-4 py-1">
          {GUIDE_RULES.map((rule) => (
            <li key={rule.token} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <div className="min-w-0">
                <span className="inline-block rounded-md border border-[#0d4f20] bg-[#ffd51f] px-2 py-0.5 font-mono text-xs font-extrabold text-[#3b1d0a]">
                  {rule.token}
                </span>
                <p className="mt-1 text-xs font-semibold text-[#0d4f20]">{rule.meaning}</p>
              </div>
              <span className="shrink-0 text-right font-mono text-xs font-bold text-[#7c3510]">
                {rule.example}
              </span>
            </li>
          ))}
        </ul>

        <p className="mt-3 text-xs font-medium text-[#0d4f20]/75">
          Common English words like <strong className="text-[#0d4f20]">bus, ticket, auto, bill, Google Pay</strong> are kept just as locals say them.
        </p>
      </div>
    </div>
  );
}

interface SuggestModalProps {
  open: boolean;
  defaultKind: "word" | "phrase";
  onClose: () => void;
}

export function SuggestModal({ open, defaultKind, onClose }: SuggestModalProps) {
  const [kind, setKind] = useState<"word" | "phrase">(defaultKind);
  const [english, setEnglish] = useState("");
  const [tamil, setTamil] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!open) return;
    setKind(defaultKind);
    setError(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, defaultKind, onClose]);

  if (!open) return null;

  const resetForm = () => {
    setEnglish("");
    setTamil("");
    setNote("");
    setError(null);
    setSubmitted(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanEnglish = english.trim();
    if (cleanEnglish.length < 2) {
      setError("Please enter at least 2 characters for the English word or phrase.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await submitSuggestion({
        kind,
        english: cleanEnglish,
        tamil: tamil.trim(),
        note: note.trim(),
      });
      setSubmitted(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not submit suggestion.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="suggest-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d4f20]/70 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="pt-card relative max-h-[90dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-3xl bg-[#fffaf0] p-5 shadow-[0_10px_0_#0d4f20] sm:p-7"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="suggest-title" className="pt-display text-xl font-extrabold text-[#0d4f20] uppercase">
              Suggest a Word or Phrase
            </h2>
            <p className="text-xs font-semibold text-[#7c3510]">
              Missing something useful for living in Tamil Nadu? Send it for review.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close suggestion form"
            className="cursor-pointer rounded-full border-2 border-[#0d4f20] bg-[#fffdf4] p-2 text-[#0d4f20] shadow-[0_3px_0_#0d4f20] hover:bg-[#ffd51f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {submitted ? (
          <div className="mt-5 rounded-2xl border-2 border-[#0d4f20] bg-[#c9f227]/60 p-5 text-center">
            <div className="mx-auto grid h-10 w-10 place-items-center rounded-full border-2 border-[#0d4f20] bg-[#1f9e3c] text-[#fffaf0]">
              <Check className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="pt-display mt-3 text-lg font-extrabold text-[#0d4f20] uppercase">
              Thanks! Suggestion received
            </p>
            <p className="mt-1 text-xs font-semibold text-[#0d4f20]/80">
              We&rsquo;ll review &ldquo;{english.trim()}&rdquo; for the curated list.
            </p>
            <div className="mt-4 flex justify-center gap-2">
              <button type="button" onClick={resetForm} className="pt-btn px-4 py-2 text-xs">
                Suggest another
              </button>
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  onClose();
                }}
                className="pt-display cursor-pointer rounded-full border-2 border-[#0d4f20] bg-[#fffdf4] px-4 py-2 text-xs font-extrabold text-[#0d4f20] uppercase shadow-[0_3px_0_#0d4f20]"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3.5">
            <div className="flex gap-2" role="group" aria-label="Suggestion type">
              {(["word", "phrase"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setKind(option)}
                  aria-pressed={kind === option}
                  className={`pt-display flex-1 cursor-pointer rounded-full border-2 border-[#0d4f20] py-1.5 text-xs font-extrabold uppercase transition-colors ${
                    kind === option
                      ? "bg-[#ffd51f] text-[#3b1d0a] shadow-[0_3px_0_#0d4f20]"
                      : "bg-[#fffdf4] text-[#0d4f20]/75 hover:bg-[#c9f227]/40"
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="suggest-english" className="block text-xs font-extrabold text-[#0d4f20] uppercase">
                English {kind} *
              </label>
              <input
                id="suggest-english"
                name="english"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={english}
                onChange={(e) => setEnglish(e.target.value)}
                placeholder={kind === "word" ? "e.g. Umbrella" : "e.g. Keep the change"}
                className="mt-1 h-10 w-full rounded-xl border-2 border-[#0d4f20] bg-white px-3 text-sm font-semibold text-[#0d4f20] focus:outline-2 focus:outline-offset-2 focus:outline-[#ffd51f]"
              />
            </div>

            <div>
              <label htmlFor="suggest-tamil" className="block text-xs font-extrabold text-[#0d4f20] uppercase">
                Tamil or Tanglish (optional)
              </label>
              <input
                id="suggest-tamil"
                name="tamil"
                type="text"
                maxLength={160}
                value={tamil}
                onChange={(e) => setTamil(e.target.value)}
                placeholder="e.g. kudai / chillarai vachukkonga"
                className="mt-1 h-10 w-full rounded-xl border-2 border-[#0d4f20] bg-white px-3 text-sm font-semibold text-[#0d4f20] focus:outline-2 focus:outline-offset-2 focus:outline-[#ffd51f]"
              />
            </div>

            <div>
              <label htmlFor="suggest-note" className="block text-xs font-extrabold text-[#0d4f20] uppercase">
                Where you&rsquo;d use it (optional)
              </label>
              <textarea
                id="suggest-note"
                name="note"
                rows={2}
                maxLength={280}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Talking to an auto driver or grocery shop"
                className="mt-1 w-full rounded-xl border-2 border-[#0d4f20] bg-white p-2.5 text-sm font-semibold text-[#0d4f20] focus:outline-2 focus:outline-offset-2 focus:outline-[#ffd51f]"
              />
            </div>

            {error && (
              <p role="alert" className="rounded-xl border border-[#3b1d0a] bg-[#ff6fb0]/35 px-3 py-2 text-xs font-bold text-[#3b1d0a]">
                {error}
              </p>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={submitting}
                className="pt-btn inline-flex items-center gap-2 px-5 py-2.5 text-xs disabled:opacity-70"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Sending...</span>
                  </>
                ) : (
                  <span>Submit suggestion</span>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
