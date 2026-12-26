// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useNotes } from "./useNotes";

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key) => store.get(key) ?? null,
    key: (index) => Array.from(store.keys())[index] ?? null,
    removeItem: (key) => {
      store.delete(key);
    },
    setItem: (key, value) => {
      store.set(key, String(value));
    },
  };
}

describe("useNotes", () => {
  let storage: Storage;

  beforeEach(() => {
    storage = createMemoryStorage();
    Object.defineProperty(window, "localStorage", {
      value: storage,
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("persists, appends, and clears personal notes in localStorage", () => {
    const { result, unmount } = renderHook(() => useNotes());
    expect(result.current.notes).toBe("");

    act(() => {
      result.current.appendNote("Give water -> thanni kudunga");
      result.current.appendNote("Auto to Central: Rs 120");
    });

    expect(result.current.notes).toBe("Give water -> thanni kudunga\nAuto to Central: Rs 120");
    expect(storage.getItem("everyday-tamil:notes:v1")).toBe(
      "Give water -> thanni kudunga\nAuto to Central: Rs 120",
    );

    unmount();
    const { result: reloaded } = renderHook(() => useNotes());
    expect(reloaded.current.notes).toBe("Give water -> thanni kudunga\nAuto to Central: Rs 120");

    act(() => {
      reloaded.current.clearNotes();
    });
    expect(reloaded.current.notes).toBe("");
    expect(storage.getItem("everyday-tamil:notes:v1")).toBeNull();
  });
});
