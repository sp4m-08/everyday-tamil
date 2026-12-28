import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Coffee, Copy, Download, ExternalLink, X } from "lucide-react";

const UPI_ID = "roysaunok@okaxis";
const UPI_PAYEE = "Saunok";
const BMC_URL = "https://buymeacoffee.com/saunokroy";

interface SupportButtonProps {
  variant: "hero" | "learn" | "about";
}

// Keep raw '@' and '%20' encoding — some UPI apps fail to parse URLSearchParams' '%40' or '+'.
function buildUpiUrl(): string {
  return `upi://pay?pa=${UPI_ID}&pn=${encodeURIComponent(UPI_PAYEE)}&cu=INR`;
}

/** Shared "Buy me a coffee" button opening a UPI QR + copy ID modal with Buy Me a Coffee fallback. */
export function SupportButton({ variant }: SupportButtonProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(UPI_ID);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure in insecure contexts.
    }
  };

  const buttonClass =
    variant === "hero"
      ? "pt-pill pt-pill-interactive inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#ffd51f] px-3 py-2 text-xs font-extrabold tracking-[0.04em] text-[#3b1d0a] uppercase focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a] sm:px-3.5 sm:text-[13px]"
      : variant === "learn"
        ? "pt-display inline-flex cursor-pointer items-center gap-1 rounded-full border-[2.5px] border-[#0d4f20] bg-[#ffd51f] px-2.5 py-1.5 text-[11px] font-extrabold tracking-[0.04em] text-[#3b1d0a] uppercase shadow-[0_4px_0_#0d4f20] transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a] sm:px-3.5 sm:text-xs"
        : "pt-display inline-flex cursor-pointer items-center gap-1.5 rounded-full border-2 border-[#0d4f20] bg-[#fffaf0] px-4 py-2 text-xs font-extrabold tracking-[0.04em] text-[#3b1d0a] uppercase shadow-[0_3px_0_#0d4f20] transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a]";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Support Everyday Tamil via UPI or Buy Me a Coffee"
        aria-haspopup="dialog"
        className={buttonClass}
      >
        <Coffee
          className={variant === "hero" ? "h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" : "h-3.5 w-3.5 shrink-0"}
          aria-hidden="true"
        />
        {variant === "hero" && (
          <>
            <span className="pt-display sm:hidden">Coffee</span>
            <span className="pt-display hidden sm:inline">Buy me a coffee</span>
          </>
        )}
        {variant === "learn" && <span className="hidden sm:inline">Buy me a coffee</span>}
        {variant === "about" && <span>Buy me a coffee</span>}
      </button>

      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d4f20]/60 p-4 backdrop-blur-[2px]"
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget) setOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="support-dialog-title"
              className="pt-card relative max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-2xl bg-[#fffdf4] p-5 text-[#0d4f20]"
            >
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close support dialog"
                className="absolute right-3 top-3 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-[#0d4f20] bg-[#fffaf0] text-[#0d4f20] hover:bg-[#ffd51f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>

              <div className="pr-8">
                <p className="pt-display inline-flex items-center gap-1.5 text-[11px] font-extrabold tracking-[0.06em] text-[#7c3510] uppercase">
                  <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Support Everyday Tamil</span>
                </p>
                <h2
                  id="support-dialog-title"
                  className="pt-display mt-0.5 text-xl font-black tracking-tight text-[#0d4f20]"
                >
                  Buy me a filter coffee
                </h2>
                <p className="mt-1 text-xs font-medium text-[#0d4f20]/75">
                  Helps keep the live translator &amp; voice audio free with no login.
                </p>
              </div>

              <div className="mt-4 flex flex-col items-center rounded-xl border-2 border-[#0d4f20] bg-white p-3.5">
                <img
                  src="/upi-qr.jpg"
                  alt={`UPI QR code for ${UPI_PAYEE} (${UPI_ID})`}
                  width={200}
                  height={200}
                  className="h-48 w-48 rounded-lg object-contain"
                />
                <p className="mt-2 text-center text-[11px] font-bold text-[#0d4f20]/75">
                  Scan from another screen, or copy the UPI ID below
                </p>

                <div className="mt-2.5 flex w-full items-center justify-between gap-2 rounded-lg border-2 border-[#0d4f20]/20 bg-[#fffaf0] px-2.5 py-1.5">
                  <code className="truncate text-xs font-extrabold text-[#3b1d0a]">{UPI_ID}</code>
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border-2 border-[#0d4f20] bg-[#c9f227] px-2.5 py-1 text-[11px] font-extrabold text-[#0d4f20] hover:bg-[#ffd51f]"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3 w-3" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        <span>Copy UPI ID</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="mt-2.5 flex w-full items-center gap-2">
                  <a
                    href="/upi-qr.jpg"
                    download="everyday-tamil-upi-qr.jpg"
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border-2 border-[#0d4f20] bg-[#fffaf0] px-3 py-1.5 text-[11px] font-extrabold text-[#0d4f20] hover:bg-[#ffd51f]/60"
                  >
                    <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Save QR</span>
                  </a>
                  <a
                    href={buildUpiUrl()}
                    className="inline-flex flex-1 items-center justify-center rounded-full border-2 border-[#0d4f20] bg-[#fffaf0] px-3 py-1.5 text-[11px] font-extrabold text-[#0d4f20] hover:bg-[#ffd51f]/60"
                  >
                    Open UPI App
                  </a>
                </div>
                <p className="mt-2 text-center text-[10px] font-medium leading-snug text-[#0d4f20]/65">
                  Tip: GPay/PhonePe may block direct browser links to personal UPI IDs — copying the
                  ID or scanning the saved QR from your app gallery works reliably.
                </p>
              </div>

              <div className="mt-3.5 border-t border-dashed border-[#0d4f20]/20 pt-3 text-center">
                <p className="mb-2 text-[11px] font-semibold text-[#0d4f20]/70">
                  Outside India or prefer cards?
                </p>
                <a
                  href={BMC_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pt-display inline-flex items-center gap-1.5 rounded-full border-2 border-[#0d4f20] bg-[#fffaf0] px-3.5 py-1.5 text-[11px] font-extrabold tracking-[0.04em] text-[#3b1d0a] uppercase hover:bg-[#ffd51f]"
                >
                  <span>Buy Me a Coffee</span>
                  <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
