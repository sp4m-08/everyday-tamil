interface KolamAccentProps {
  variant?: "mark" | "frame";
  className?: string;
}

export function KolamAccent({ variant = "mark", className = "" }: KolamAccentProps) {
  if (variant === "frame") {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 240 240"
        fill="none"
        className={`pointer-events-none select-none ${className}`}
      >
        <g stroke="#0d4f20" strokeOpacity="0.16" strokeWidth="2.2">
          <path d="M120 20C146 20 160 44 160 70C160 96 146 110 120 110C94 110 80 96 80 70C80 44 94 20 120 20Z" />
          <path d="M120 130C146 130 160 144 160 170C160 196 146 220 120 220C94 220 80 196 80 170C80 144 94 130 120 130Z" />
          <path d="M20 120C20 94 44 80 70 80C96 80 110 94 110 120C110 146 96 160 70 160C44 160 20 146 20 120Z" />
          <path d="M130 120C130 94 144 80 170 80C196 80 220 94 220 120C220 146 196 160 170 160C144 160 130 146 130 120Z" />
          <rect
            x="78"
            y="78"
            width="84"
            height="84"
            rx="24"
            transform="rotate(45 120 120)"
            stroke="#fffaf0"
            strokeOpacity="0.55"
          />
        </g>
        <g fill="#0d4f20" fillOpacity="0.32">
          <circle cx="120" cy="65" r="3" />
          <circle cx="120" cy="175" r="3" />
          <circle cx="65" cy="120" r="3" />
          <circle cx="175" cy="120" r="3" />
          <circle cx="120" cy="120" r="3.8" fill="#fffaf0" fillOpacity="0.8" />
        </g>
      </svg>
    );
  }

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 28 28"
      fill="none"
      className={`shrink-0 select-none ${className}`}
    >
      <path
        d="M14 3.5C17.2 3.5 18.8 6.2 18.8 9C18.8 11.8 21.5 13.2 24.5 14C21.5 14.8 18.8 16.2 18.8 19C18.8 21.8 17.2 24.5 14 24.5C10.8 24.5 9.2 21.8 9.2 19C9.2 16.2 6.5 14.8 3.5 14C6.5 13.2 9.2 11.8 9.2 9C9.2 6.2 10.8 3.5 14 3.5Z"
        stroke="#0d4f20"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="14" cy="14" r="2" fill="#ff7a1a" />
      <circle cx="14" cy="7.5" r="1.2" fill="#0d4f20" />
      <circle cx="14" cy="20.5" r="1.2" fill="#0d4f20" />
      <circle cx="7.5" cy="14" r="1.2" fill="#0d4f20" />
      <circle cx="20.5" cy="14" r="1.2" fill="#0d4f20" />
    </svg>
  );
}
