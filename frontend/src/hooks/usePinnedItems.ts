import { useCallback, useState } from "react";

const STORAGE_KEY = "everyday-tamil:pins:v1";

function loadPins(): Set<string> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((v): v is string => typeof v === "string")) : new Set();
  } catch {
    return new Set();
  }
}

export function usePinnedItems() {
  const [pins, setPins] = useState<Set<string>>(() => loadPins());

  const togglePin = useCallback((key: string) => {
    setPins((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(next)));
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  }, []);

  const isPinned = useCallback((key: string) => pins.has(key), [pins]);

  return { pins, isPinned, togglePin };
}
