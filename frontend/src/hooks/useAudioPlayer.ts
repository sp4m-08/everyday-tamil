import { useCallback, useEffect, useRef, useState } from "react";
import { resolveApiUrl } from "../api/client";

export type AudioStatus = "idle" | "loading" | "playing" | "error";
export type PlaybackRate = 1 | 0.75;

export interface AudioPlayerState {
  activeId: string | null;
  status: AudioStatus;
  errorId: string | null;
  playbackRate: PlaybackRate;
  setPlaybackRate: (rate: PlaybackRate) => void;
  togglePlay: (id: string, url: string) => void;
  stop: () => void;
}

export function useAudioPlayer(): AudioPlayerState {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [status, setStatus] = useState<AudioStatus>("idle");
  const [errorId, setErrorId] = useState<string | null>(null);
  const [playbackRate, setPlaybackRateState] = useState<PlaybackRate>(1);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeIdRef = useRef<string | null>(null);
  const statusRef = useRef<AudioStatus>("idle");
  const rateRef = useRef<PlaybackRate>(1);
  // Sequence counter prevents async play() or media events from stale tracks mutating state.
  const seqRef = useRef(0);

  const getAudio = useCallback(() => {
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.preload = "none";
    }
    return audioRef.current;
  }, []);

  const stop = useCallback(() => {
    seqRef.current += 1;
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    activeIdRef.current = null;
    statusRef.current = "idle";
    setActiveId(null);
    setStatus("idle");
  }, []);

  const setPlaybackRate = useCallback((rate: PlaybackRate) => {
    rateRef.current = rate;
    setPlaybackRateState(rate);
    const audio = audioRef.current;
    if (audio) {
      audio.defaultPlaybackRate = rate;
      audio.playbackRate = rate;
    }
  }, []);

  const togglePlay = useCallback(
    (id: string, url: string) => {
      if (activeIdRef.current === id && (statusRef.current === "playing" || statusRef.current === "loading")) {
        stop();
        return;
      }

      const resolved = resolveApiUrl(url);
      if (!resolved) {
        activeIdRef.current = null;
        statusRef.current = "error";
        setActiveId(null);
        setErrorId(id);
        setStatus("error");
        return;
      }

      const audio = getAudio();
      const seq = ++seqRef.current;

      audio.pause();
      audio.src = resolved;
      audio.defaultPlaybackRate = rateRef.current;
      audio.playbackRate = rateRef.current;

      activeIdRef.current = id;
      statusRef.current = "loading";
      setActiveId(id);
      setErrorId(null);
      setStatus("loading");

      const handlePlaying = () => {
        if (seqRef.current !== seq) return;
        audio.playbackRate = rateRef.current;
        statusRef.current = "playing";
        setStatus("playing");
      };

      const handleEnded = () => {
        if (seqRef.current !== seq) return;
        activeIdRef.current = null;
        statusRef.current = "idle";
        setActiveId(null);
        setStatus("idle");
      };

      const handleError = () => {
        if (seqRef.current !== seq) return;
        activeIdRef.current = null;
        statusRef.current = "error";
        setActiveId(null);
        setErrorId(id);
        setStatus("error");
      };

      audio.onplaying = handlePlaying;
      audio.onended = handleEnded;
      audio.onerror = handleError;

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise
          .then(() => {
            if (seqRef.current !== seq) return;
            audio.playbackRate = rateRef.current;
            statusRef.current = "playing";
            setStatus("playing");
          })
          .catch(() => {
            if (seqRef.current !== seq) return;
            activeIdRef.current = null;
            statusRef.current = "error";
            setActiveId(null);
            setErrorId(id);
            setStatus("error");
          });
      }
    },
    [getAudio, stop],
  );

  useEffect(() => {
    return () => {
      seqRef.current += 1;
      const audio = audioRef.current;
      if (audio) {
        audio.onplaying = null;
        audio.onended = null;
        audio.onerror = null;
        audio.pause();
        audio.src = "";
      }
    };
  }, []);

  return {
    activeId,
    status,
    errorId,
    playbackRate,
    setPlaybackRate,
    togglePlay,
    stop,
  };
}
