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
  it("renders playful hero headline, Vanakkam audio card, and primary CTA", () => {
    render(createElement(MemoryRouter, null, createElement(LandingPage)));
    expect(screen.getByRole("heading", { name: /speak tamil every day/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /play vanakkam pronunciation/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /50 most important/i }).getAttribute("href")).toBe("/learn");
  });
});
