// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { translateText } from "../api/client";
import { TranslateCard } from "./LearnTools";

describe("TranslateCard speech-to-text", () => {
  afterEach(() => {
    cleanup();
    delete (window as Window & { SpeechRecognition?: unknown }).SpeechRecognition;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("hides the Speak button when Web Speech API is unavailable", () => {
    render(<TranslateCard words={[]} phrases={[]} onSaveToNotes={vi.fn()} />);
    expect(screen.queryByRole("button", { name: /speak/i })).toBeNull();
  });

  it("records native speech in en-IN and ta-IN into the translate box", () => {
    class MockSpeechRecognition {
      lang = "";
      continuous = false;
      interimResults = false;
      onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null = null;
      onerror = null;
      onend = null;
      start = vi.fn();
      stop = vi.fn();
      abort = vi.fn();
      constructor() {
        instances.push(this);
      }
    }

    const instances: MockSpeechRecognition[] = [];
    (window as Window & { SpeechRecognition?: unknown }).SpeechRecognition = MockSpeechRecognition;

    render(<TranslateCard words={[]} phrases={[]} onSaveToNotes={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /speak english/i }));
    expect(instances[0].lang).toBe("en-IN");
    expect(instances[0].start).toHaveBeenCalledTimes(1);

    act(() => {
      instances[0].onresult?.({
        results: [{ 0: { transcript: "please stop near the gate" }, isFinal: true }],
      });
    });
    expect((screen.getByLabelText(/what do you want to say/i) as HTMLTextAreaElement).value).toBe(
      "please stop near the gate",
    );

    fireEvent.click(screen.getByRole("button", { name: /tamil → english/i }));
    fireEvent.click(screen.getByRole("button", { name: /speak tamil/i }));
    expect(instances[1].lang).toBe("ta-IN");
  });

  it("automatically retries transient 500 internal server errors in translateText", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "internal server error" }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            translated_text: "இங்க நில்லுங்க",
            romanized: "Inga nillunga",
            direction: "en-to-ta",
            cached: false,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const res = await translateText("stop here", "en-to-ta");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(res.romanized).toBe("Inga nillunga");
  });
});
