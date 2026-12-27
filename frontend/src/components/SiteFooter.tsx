import { Link } from "react-router-dom";
import { KolamAccent } from "./KolamAccent";

interface SiteFooterProps {
  variant: "green" | "paper";
}

function LinkedInOutlineIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 shrink-0"
      aria-hidden="true"
    >
      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
      <rect width="4" height="12" x="2" y="9" />
      <circle cx="4" cy="4" r="2" />
    </svg>
  );
}

/** Shared page footer with contact email, About/Privacy links, and LinkedIn link. */
export function SiteFooter({ variant }: SiteFooterProps) {
  const isGreen = variant === "green";

  return (
    <footer
      className={
        isGreen
          ? "pt-safe-bottom relative z-10 border-t-2 border-[#0d4f20]/25 bg-[#1f9e3c]/90 pt-3.5 text-[#fffaf0]"
          : "pt-safe-bottom border-t-2 border-[#0d4f20]/15 bg-[#fffdf4] pt-4 text-center text-xs font-semibold text-[#0d4f20]/80"
      }
    >
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-3 px-4 py-1 text-center sm:flex-row sm:px-8 sm:text-left">
        <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs font-semibold sm:justify-start sm:text-[13px]">
          {isGreen && <KolamAccent variant="mark" className="mr-0.5 h-4 w-4 shrink-0" />}
          <span
            className={`pt-display font-extrabold uppercase tracking-[0.06em] ${
              isGreen ? "text-[#dcff5c]" : "text-[#0d4f20]"
            }`}
          >
            Everyday Tamil
          </span>
          {isGreen && (
            <>
              <span className="text-[#fffaf0]/50" aria-hidden="true">·</span>
              <span className="text-[#fffaf0]/95">Spoken Tamil for living in Tamil Nadu</span>
            </>
          )}
          <span className={isGreen ? "text-[#fffaf0]/50" : ""} aria-hidden="true">·</span>
          <Link
            to="/about"
            className={
              isGreen
                ? "underline decoration-[#fffaf0]/40 underline-offset-2 hover:text-[#ffd51f] hover:decoration-[#ffd51f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd51f]"
                : "font-bold text-[#0d4f20] underline decoration-[#0d4f20]/30 underline-offset-2 hover:text-[#3b1d0a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a]"
            }
          >
            About
          </Link>
          <span className={isGreen ? "text-[#fffaf0]/50" : ""} aria-hidden="true">·</span>
          <Link
            to="/privacy"
            className={
              isGreen
                ? "underline decoration-[#fffaf0]/40 underline-offset-2 hover:text-[#ffd51f] hover:decoration-[#ffd51f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd51f]"
                : "font-bold text-[#0d4f20] underline decoration-[#0d4f20]/30 underline-offset-2 hover:text-[#3b1d0a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a]"
            }
          >
            Privacy
          </Link>
          <span className={isGreen ? "text-[#fffaf0]/50" : ""} aria-hidden="true">·</span>
          <span>
            For any issues, contact{" "}
            <a
              href="mailto:roysaunok@gmail.com"
              className={
                isGreen
                  ? "underline decoration-[#ffd51f] decoration-2 underline-offset-2 hover:text-[#ffd51f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd51f]"
                  : "font-bold text-[#0d4f20] underline decoration-[#ffd51f] decoration-2 underline-offset-2 hover:text-[#3b1d0a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a]"
              }
            >
              roysaunok@gmail.com
            </a>
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <a
            href="https://www.linkedin.com/in/saunok-roy/"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Connect with Saunok Roy on LinkedIn"
            className={`inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-1 text-[11px] font-extrabold tracking-[0.04em] uppercase transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 ${
              isGreen
                ? "border-[#fffaf0]/85 bg-transparent text-[#fffaf0] hover:bg-[#fffaf0] hover:text-[#0d4f20] focus-visible:outline-[#ffd51f]"
                : "border-[#0d4f20] bg-transparent text-[#0d4f20] hover:bg-[#ffd51f] focus-visible:outline-[#3b1d0a]"
            }`}
          >
            <span className="pt-display">Connect</span>
            <span className="inline-flex rounded border border-current p-0.5">
              <LinkedInOutlineIcon />
            </span>
          </a>

          {isGreen && (
            <nav aria-label="Footer" className="flex flex-wrap items-center justify-center gap-2">
              <Link
                to="/learn?tab=words"
                className="pt-display rounded-full border-2 border-[#0d4f20] bg-[#fffaf0] px-3 py-1 text-[11px] font-extrabold tracking-[0.05em] text-[#0d4f20] uppercase shadow-[0_2px_0_#0d4f20] transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd51f]"
              >
                50 Words
              </Link>
              <Link
                to="/learn?tab=phrases"
                className="pt-display rounded-full border-2 border-[#0d4f20] bg-[#ffd51f] px-3 py-1 text-[11px] font-extrabold tracking-[0.05em] text-[#3b1d0a] uppercase shadow-[0_2px_0_#0d4f20] transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd51f]"
              >
                50 Phrases
              </Link>
            </nav>
          )}
        </div>
      </div>
    </footer>
  );
}
