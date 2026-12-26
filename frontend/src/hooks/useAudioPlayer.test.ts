// @vitest-environment jsdom
import { createElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { act, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchWords } from "../api/client";
import { LandingPage } from "../pages/LandingPage";
import { useAudioPlayer } from "./useAudioPlayer";

class MockAudio {
  src = "";
  preload = "";
  defaultPlaybackRate = 1;
  playbackRate = 1;
  currentTime = 0;
  onplaying: (() => void) | null = null;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  pause = vi.fn();
  play = vi.fn(() => Promise.resolve());
}

describe("useAudioPlayer", () => {
  let instances: MockAudio[];

  beforeEach(() => {
    instances = [];
    vi.stubGlobal(
      "Audio",
      vi.fn(() => {
        const audio = new MockAudio();
        instances.push(audio);
        return audio;
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uses one shared audio element, switches tracks cleanly, and updates playbackRate immediately", async () => {
    const { result } = renderHook(() => useAudioPlayer());

    await act(async () => {
      result.current.togglePlay("word-1", "/audio/word-1.mp3");
    });

    expect(instances).toHaveLength(1);
    expect(result.current.activeId).toBe("word-1");
    expect(result.current.status).toBe("playing");

    act(() => {
      result.current.setPlaybackRate(0.75);
    });
    expect(result.current.playbackRate).toBe(0.75);
    expect(instances[0].playbackRate).toBe(0.75);

    await act(async () => {
      result.current.togglePlay("word-2", "/audio/word-2.mp3");
    });
    expect(instances).toHaveLength(1);
    expect(instances[0].pause).toHaveBeenCalled();
    expect(instances[0].src).toBe("/audio/word-2.mp3");
    expect(instances[0].playbackRate).toBe(0.75);
    expect(result.current.activeId).toBe("word-2");

    act(() => {
      instances[0].onended?.();
    });
    expect(result.current.activeId).toBeNull();
    expect(result.current.status).toBe("idle");
  });

  it("reports error state when audio playback fails", async () => {
    const { result } = renderHook(() => useAudioPlayer());

    await act(async () => {
      result.current.togglePlay("word-err", "");
    });
    expect(result.current.status).toBe("error");
    expect(result.current.errorId).toBe("word-err");
  });
});

describe("api client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("passes category and query params to /api/v1/words", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([]),
    });
    vi.stubGlobal("fetch", mockFetch);

    await fetchWords("food", "thanni");
    expect(mockFetch).toHaveBeenCalledWith("/api/v1/words?category=food&q=thanni", {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: undefined,
    });
  });
});

describe("LandingPage", () => {
  it("renders playful hero headline, Vanakkam audio card, and word/phrase CTAs", () => {
    render(createElement(MemoryRouter, null, createElement(LandingPage)));
    expect(screen.getByRole("heading", { name: /need to know enough tamil to get by\?/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /play vanakkam pronunciation/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /important words/i }).getAttribute("href")).toBe("/learn?tab=words");
    expect(screen.getByRole("link", { name: /important phrases/i }).getAttribute("href")).toBe("/learn?tab=phrases");
  });
});

import { usePinnedItems } from "./usePinnedItems";
import { useOfflineAudio } from "./useOfflineAudio";

function stubMemoryStorage() {
  const store = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (k: string) => store.get(k) ?? null,
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    removeItem: (k: string) => {
      store.delete(k);
    },
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
  };
  Object.defineProperty(window, "localStorage", {
    value: mockStorage,
    configurable: true,
    writable: true,
  });
  return mockStorage;
}

describe("usePinnedItems", () => {
  beforeEach(() => {
    stubMemoryStorage();
  });

  it("toggles pins and persists them to localStorage", () => {
    const { result } = renderHook(() => usePinnedItems());
    expect(result.current.isPinned("word:1")).toBe(false);

    act(() => {
      result.current.togglePin("word:1");
    });
    expect(result.current.isPinned("word:1")).toBe(true);
    expect(JSON.parse(window.localStorage.getItem("everyday-tamil:pins:v1") || "[]")).toEqual([
      "word:1",
    ]);

    act(() => {
      result.current.togglePin("word:1");
    });
    expect(result.current.isPinned("word:1")).toBe(false);
  });
});

describe("useOfflineAudio", () => {
  beforeEach(() => {
    stubMemoryStorage();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("downloads unique uncached audio URLs into Cache Storage", async () => {
    const put = vi.fn().mockResolvedValue(undefined);
    const match = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("caches", {
      open: vi.fn().mockResolvedValue({ match, put }),
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, status: 200 }),
    );

    const { result } = renderHook(() =>
      useOfflineAudio(["/audio/word-1.mp3", "/audio/word-1.mp3", "/audio/phrase-1.mp3"]),
    );

    await act(async () => {
      await result.current.downloadAll();
    });

    expect(result.current.state).toBe("ready");
    expect(result.current.progress).toEqual({ done: 2, total: 2 });
    expect(put).toHaveBeenCalledTimes(2);
  });
});

import { submitSuggestion } from "../api/client";

describe("submitSuggestion", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("posts a suggestion payload to /api/v1/suggestions", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ id: 1, kind: "word", english: "Umbrella", tamil: "", note: "" }),
    });
    vi.stubGlobal("fetch", mockFetch);

    const res = await submitSuggestion({ kind: "word", english: "Umbrella" });
    expect(res.id).toBe(1);
    expect(mockFetch).toHaveBeenCalledWith(
      "/api/v1/suggestions",
      expect.objectContaining({ method: "POST" }),
    );
  });
});
