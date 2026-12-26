import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { AudioButton } from "../components/AudioButton";
import { KolamAccent } from "../components/KolamAccent";
import { useAudioPlayer } from "../hooks/useAudioPlayer";

const HEADLINE_WORDS = ["Speak", "everyday", "Tamil", "from", "day", "one."];

export function LandingPage() {
  const { activeId, status, errorId, togglePlay } = useAudioPlayer();

  return (
    <div className="relative flex min-h-[100dvh] flex-col overflow-x-hidden bg-white">
      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5 sm:px-8">
        <Link
          to="/"
          className="inline-flex items-center gap-2.5 text-[15px] font-semibold tracking-[-0.02em] text-[#171717] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3784F4]"
        >
          <KolamAccent variant="mark" className="h-6 w-6" />
          <span>Everyday Tamil</span>
        </Link>

        <Link
          to="/learn"
          className="pill-interactive inline-flex h-9 items-center gap-1.5 rounded-full border border-[#EAEAEA] bg-[#F6F4EF] px-4 text-sm font-medium text-[#343433] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3784F4]"
        >
          <span>Learn</span>
          <ArrowRight className="h-3.5 w-3.5 text-[#848281]" aria-hidden="true" />
        </Link>
      </header>

      <main className="relative flex flex-1 items-center justify-center px-5 pb-12 pt-4 sm:px-8">
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-80"
          aria-hidden="true"
        >
          <KolamAccent variant="frame" className="h-[320px] w-[320px] sm:h-[420px] sm:w-[420px]" />
        </div>

        <div className="relative z-10 mx-auto flex w-full max-w-xl flex-col items-center text-center">
          <span className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#EFEEEB] bg-[#FBFAF9] px-3.5 py-1 text-xs font-medium text-[#848281]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#FF5310]" aria-hidden="true" />
            Spoken Tamil for Tamil Nadu
          </span>

          <h1
            className="text-4xl font-semibold leading-[1.08] tracking-[-0.03em] text-[#171717] sm:text-5xl"
            style={{ perspective: "600px" }}
          >
            {HEADLINE_WORDS.map((word, index) => (
              <span key={`${word}-${index}`} className="inline-block overflow-hidden align-bottom pb-1">
                <span
                  className="word-in"
                  style={{ animationDelay: `${index * 75}ms` }}
                >
                  {word}
                </span>
                {index < HEADLINE_WORDS.length - 1 ? "\u00A0" : ""}
              </span>
            ))}
          </h1>

          <p className="mt-4 max-w-md text-base leading-relaxed text-[#494440] sm:text-[17px]">
            Real spoken Tamil for shops, autos, and neighbors—not textbook prose. Hear clear native audio and learn the exact phrases people use daily.
          </p>

          <section
            aria-label="Sample pronunciation"
            className="panel-spring panel-spring-hover mt-8 w-full max-w-md rounded-2xl border border-[#EFEEEB] bg-[#FBFAF9] p-4 text-left shadow-[0_2px_10px_rgba(23,23,23,0.03)] sm:p-5"
          >
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-baseline gap-2.5">
                  <span className="text-2xl font-semibold tracking-[-0.02em] text-[#171717] sm:text-[26px]">
                    வணக்கம்
                  </span>
                  <span className="text-sm font-medium text-[#848281]">Vanakkam</span>
                </div>
                <p className="mt-1 text-sm text-[#494440]">
                  <span className="font-mono text-[13px] font-medium text-[#343433]">va-NAK-kam</span>
                  <span className="mx-1.5 text-[#848281]">·</span>
                  <span>Hello / Greetings</span>
                </p>
              </div>

              <AudioButton
                id="sample-vanakkam"
                url="/audio/word-1.mp3"
                label="Play Vanakkam pronunciation"
                activeId={activeId}
                status={status}
                errorId={errorId}
                onToggle={togglePlay}
              />
            </div>
          </section>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/learn"
              className="pill-interactive inline-flex h-12 items-center gap-2 rounded-full bg-[#3784F4] px-7 text-[15px] font-medium text-white shadow-[0_6px_18px_rgba(55,132,244,0.22)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3784F4]"
            >
              <span>50 Most Important</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
