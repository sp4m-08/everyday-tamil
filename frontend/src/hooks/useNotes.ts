import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "everyday-tamil:notes:v1";

function loadNotes(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function useNotes() {
  const [notes, setNotes] = useState<string>(loadNotes);

  useEffect(() => {
    try {
      if (notes === "") {
        window.localStorage.removeItem(STORAGE_KEY);
      } else {
        window.localStorage.setItem(STORAGE_KEY, notes);
      }
    } catch {
      // Ignore storage quota / private mode failures.
    }
  }, [notes]);

  const appendNote = useCallback((line: string) => {
    const clean = line.trim();
    if (!clean) return;
    setNotes((prev) => (prev.trim() ? `${prev.trimEnd()}\n${clean}` : clean));
  }, []);

  const clearNotes = useCallback(() => {
    setNotes("");
  }, []);

  return { notes, setNotes, appendNote, clearNotes };
}
