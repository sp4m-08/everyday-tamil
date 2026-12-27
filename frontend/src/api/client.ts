export interface Category {
  id: number;
  slug: string;
  name: string;
}

export interface Word {
  id: number;
  category_id: number;
  category_slug: string;
  category_name: string;
  position: number;
  english: string;
  tamil: string;
  romanized: string;
  pronunciation: string;
  example_tamil: string;
  example_romanized: string;
  example_english: string;
  word_audio_url: string;
  example_audio_url: string;
  verified: boolean;
}

export interface Phrase {
  id: number;
  category_id: number;
  category_slug: string;
  category_name: string;
  position: number;
  english: string;
  tamil: string;
  pronunciation: string;
  audio_url: string;
  verified: boolean;
}

export interface VocabularySnapshot {
  categories: Category[];
  words: Word[];
  phrases: Phrase[];
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").trim().replace(/\/+$/, "");
const CACHE_STORAGE_KEY = "everyday-tamil:vocab:v1";

let memorySnapshot: VocabularySnapshot | null = null;
let inflightSnapshot: Promise<VocabularySnapshot> | null = null;

export function resolveApiUrl(path: string): string {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}

async function fetchJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(resolveApiUrl(path), {
    method: "GET",
    headers: { Accept: "application/json" },
    signal,
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const data = (await response.json()) as { error?: string };
      if (data?.error) message = data.error;
    } catch {
      // Ignore non-JSON error payloads and keep HTTP status message.
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

function buildQuery(category?: string, q?: string): string {
  const params = new URLSearchParams();
  const cleanCategory = (category ?? "").trim();
  const cleanQuery = (q ?? "").trim().slice(0, 100);
  if (cleanCategory) params.set("category", cleanCategory);
  if (cleanQuery) params.set("q", cleanQuery);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export function fetchCategories(signal?: AbortSignal): Promise<Category[]> {
  return fetchJson<Category[]>("/api/v1/categories", signal);
}

export function fetchWords(
  category = "",
  q = "",
  signal?: AbortSignal,
): Promise<Word[]> {
  return fetchJson<Word[]>(`/api/v1/words${buildQuery(category, q)}`, signal);
}

export function fetchPhrases(
  category = "",
  q = "",
  signal?: AbortSignal,
): Promise<Phrase[]> {
  return fetchJson<Phrase[]>(`/api/v1/phrases${buildQuery(category, q)}`, signal);
}

export function getCachedVocabulary(): VocabularySnapshot | null {
  if (memorySnapshot) return memorySnapshot;
  try {
    const raw = window.localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as VocabularySnapshot;
    if (Array.isArray(parsed?.words) && Array.isArray(parsed?.phrases) && Array.isArray(parsed?.categories)) {
      memorySnapshot = parsed;
      return parsed;
    }
  } catch {
    // Ignore storage access or malformed cache errors.
  }
  return null;
}

export function fetchAllVocabulary(signal?: AbortSignal): Promise<VocabularySnapshot> {
  if (!signal && inflightSnapshot) {
    return inflightSnapshot;
  }

  const run = Promise.all([
    fetchCategories(signal),
    fetchWords("", "", signal),
    fetchPhrases("", "", signal),
  ]).then(([categories, words, phrases]) => {
    const snapshot = { categories, words, phrases };
    memorySnapshot = snapshot;
    try {
      window.localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // Ignore storage quota errors.
    }
    return snapshot;
  });

  if (!signal) {
    inflightSnapshot = run.finally(() => {
      inflightSnapshot = null;
    });
    return inflightSnapshot;
  }
  return run;
}

export interface SuggestionInput {
  kind: "word" | "phrase";
  english: string;
  tamil?: string;
  note?: string;
}

export interface SuggestionResult {
  id: number;
  kind: "word" | "phrase";
  english: string;
  tamil: string;
  note: string;
}

export interface TranslateResponse {
  translated_text: string;
  romanized?: string;
  direction: TranslateDirection;
  cached: boolean;
}

export type TranslateDirection = "en-to-ta" | "ta-to-en";

class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function postJson<TRes>(path: string, body: unknown, signal?: AbortSignal): Promise<TRes> {
  const response = await fetch(resolveApiUrl(path), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const data = (await response.json()) as { error?: string };
      if (data?.error) message = data.error;
    } catch {
      // Ignore non-JSON error payloads.
    }
    throw new ApiError(message, response.status);
  }

  return (await response.json()) as TRes;
}

function waitAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (!signal) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
  if (signal.aborted) {
    return Promise.reject(new DOMException("Aborted", "AbortError"));
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

export function submitSuggestion(input: SuggestionInput): Promise<SuggestionResult> {
  return postJson<SuggestionResult>("/api/v1/suggestions", input);
}

export async function translateText(
  text: string,
  direction: TranslateDirection,
  signal?: AbortSignal,
): Promise<TranslateResponse> {
  const delaysMs = [400, 900];
  for (let attempt = 0; ; attempt++) {
    try {
      return await postJson<TranslateResponse>("/api/v1/translate", { text, direction }, signal);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") throw err;
      const isMissingConfig =
        err instanceof ApiError && err.status === 503 && err.message.includes("SARVAM_API_KEY");
      const retryable = !(err instanceof ApiError) || (err.status >= 500 && !isMissingConfig);
      if (!retryable || attempt >= delaysMs.length) {
        throw err;
      }
      await waitAbortable(delaysMs[attempt], signal);
    }
  }
}

export async function synthesizeTamilAudio(text: string, signal?: AbortSignal): Promise<Blob> {
  const delaysMs = [400];
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(resolveApiUrl("/api/v1/tts"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({ text }),
        signal,
      });
      if (!response.ok) {
        let message = `Audio failed (${response.status})`;
        try {
          const data = (await response.json()) as { error?: string };
          if (data?.error) message = data.error;
        } catch {
          // Ignore non-JSON payloads.
        }
        throw new ApiError(message, response.status);
      }
      return await response.blob();
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") throw err;
      const isMissingConfig =
        err instanceof ApiError && err.status === 503 && err.message.includes("SARVAM_API_KEY");
      const retryable = !(err instanceof ApiError) || (err.status >= 500 && !isMissingConfig);
      if (!retryable || attempt >= delaysMs.length) {
        throw err;
      }
      await waitAbortable(delaysMs[attempt], signal);
    }
  }
}
