import { Loader2, RotateCcw, Volume2 } from "lucide-react";
import type { AudioStatus } from "../hooks/useAudioPlayer";

interface AudioButtonProps {
  id: string;
  url: string;
  label: string;
  activeId: string | null;
  status: AudioStatus;
  errorId: string | null;
  onToggle: (id: string, url: string) => void;
  idleText?: string;
  compact?: boolean;
  className?: string;
}

export function AudioButton({
  id,
  url,
  label,
  activeId,
  status,
  errorId,
  onToggle,
  idleText = "Play",
  compact = false,
  className = "",
}: AudioButtonProps) {
  const isCurrent = activeId === id;
  const isLoading = isCurrent && status === "loading";
  const isPlaying = isCurrent && status === "playing";
  const isError = errorId === id && status === "error";

  const sizeClass = compact ? "h-9 px-3.5 text-xs" : "h-10 px-4 text-[13px]";

  let toneClass =
    "border-[#0d4f20] bg-[#ffd51f] text-[#0d4f20] shadow-[0_3px_0_#0d4f20] hover:-translate-y-0.5 hover:shadow-[0_4px_0_#0d4f20] active:translate-y-0.5 active:shadow-[0_1px_0_#0d4f20]";
  if (isPlaying) {
    toneClass =
      "border-[#0d4f20] bg-[#1f9e3c] text-[#fffaf0] shadow-[0_3px_0_#0d4f20] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0_#0d4f20]";
  } else if (isLoading) {
    toneClass =
      "border-[#0d4f20] bg-[#56c6ff] text-[#0d4f20] shadow-[0_3px_0_#0d4f20]";
  } else if (isError) {
    toneClass =
      "border-[#3b1d0a] bg-[#ff6fb0] text-[#3b1d0a] shadow-[0_3px_0_#3b1d0a] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0_#3b1d0a]";
  }

  return (
    <button
      type="button"
      onClick={() => onToggle(id, url)}
      aria-label={isError ? `${label} unavailable, retry` : isPlaying ? `Stop ${label}` : label}
      aria-pressed={isPlaying}
      className={`pt-display inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border-2 font-extrabold tracking-[0.04em] uppercase transition-transform duration-150 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a] ${sizeClass} ${toneClass} ${className}`}
    >
      {isLoading ? (
        <>
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          <span>Loading</span>
        </>
      ) : isPlaying ? (
        <>
          <span className="inline-flex h-3 items-end gap-0.5" aria-hidden="true">
            <span className="eq-bar h-2.5 w-0.5 rounded-full bg-[#fffaf0]" />
            <span className="eq-bar eq-bar-2 h-3 w-0.5 rounded-full bg-[#fffaf0]" />
            <span className="eq-bar eq-bar-3 h-2 w-0.5 rounded-full bg-[#fffaf0]" />
          </span>
          <span>Playing</span>
        </>
      ) : isError ? (
        <>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Unavailable</span>
        </>
      ) : (
        <>
          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{idleText}</span>
        </>
      )}
    </button>
  );
}
