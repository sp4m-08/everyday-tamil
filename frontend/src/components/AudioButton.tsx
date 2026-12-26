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

  const sizeClass = compact ? "h-9 px-3 text-[13px]" : "h-10 px-3.5 text-sm";

  let toneClass =
    "bg-[#F6F4EF] border-[#EAEAEA] text-[#343433] hover:bg-[#F2F0ED]";
  if (isPlaying) {
    toneClass =
      "bg-[#44C67F]/12 border-[#44C67F]/50 text-[#1F7A49]";
  } else if (isLoading) {
    toneClass =
      "bg-[#3784F4]/10 border-[#3784F4]/40 text-[#3784F4]";
  } else if (isError) {
    toneClass =
      "bg-[#EF4444]/10 border-[#EF4444]/40 text-[#EF4444]";
  }

  return (
    <button
      type="button"
      onClick={() => onToggle(id, url)}
      aria-label={isError ? `${label} unavailable, retry` : isPlaying ? `Stop ${label}` : label}
      aria-pressed={isPlaying}
      className={`pill-interactive inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3784F4] ${sizeClass} ${toneClass} ${className}`}
    >
      {isLoading ? (
        <>
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          <span>Loading</span>
        </>
      ) : isPlaying ? (
        <>
          <span className="inline-flex h-3 items-end gap-0.5" aria-hidden="true">
            <span className="eq-bar h-2.5 w-0.5 rounded-full bg-[#44C67F]" />
            <span className="eq-bar eq-bar-2 h-3 w-0.5 rounded-full bg-[#44C67F]" />
            <span className="eq-bar eq-bar-3 h-2 w-0.5 rounded-full bg-[#44C67F]" />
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
          <Volume2 className="h-3.5 w-3.5 text-[#3784F4]" aria-hidden="true" />
          <span>{idleText}</span>
        </>
      )}
    </button>
  );
}
