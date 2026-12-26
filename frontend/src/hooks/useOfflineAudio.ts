import { useCallback, useEffect, useState } from "react";
import { resolveApiUrl } from "../api/client";

export type OfflineState = "idle" | "downloading" | "ready" | "error" | "unsupported";

const CACHE_NAME = "everyday-tamil-v3";
const READY_STORAGE_KEY = "everyday-tamil:offline-audio:v1";

export function useOfflineAudio(urls: string[]) {
  const [state, setState] = useState<OfflineState>(() => {
    if (typeof window === "undefined" || !("caches" in window)) return "unsupported";
    try {
      return window.localStorage.getItem(READY_STORAGE_KEY) === "1" ? "ready" : "idle";
    } catch {
      return "idle";
    }
  });
  const [progress, setProgress] = useState({ done: 0, total: urls.length });

  useEffect(() => {
    setProgress((prev) => ({ ...prev, total: urls.length }));
  }, [urls.length]);

  const downloadAll = useCallback(async () => {
    if (typeof window === "undefined" || !("caches" in window)) {
      setState("unsupported");
      return;
    }
    const uniqueUrls = Array.from(new Set(urls.map((u) => resolveApiUrl(u)).filter(Boolean)));
    if (uniqueUrls.length === 0) return;

    setState("downloading");
    setProgress({ done: 0, total: uniqueUrls.length });

    try {
      const cache = await window.caches.open(CACHE_NAME);
      let done = 0;
      let nextIdx = 0;
      let failed = 0;
      const concurrency = 6;

      const worker = async () => {
        while (nextIdx < uniqueUrls.length) {
          const url = uniqueUrls[nextIdx++];
          try {
            const hit = await cache.match(url);
            if (!hit) {
              const res = await fetch(url);
              if (res.ok && res.status === 200) {
                await cache.put(url, res);
              } else {
                failed++;
              }
            }
          } catch {
            failed++;
          } finally {
            done++;
            setProgress({ done, total: uniqueUrls.length });
          }
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(concurrency, uniqueUrls.length) }, () => worker()),
      );

      if (failed > 0) {
        setState("error");
        return;
      }

      try {
        window.localStorage.setItem(READY_STORAGE_KEY, "1");
      } catch {
        // Ignore storage quota errors.
      }
      setState("ready");
    } catch {
      setState("error");
    }
  }, [urls]);

  return { state, progress, downloadAll };
}
