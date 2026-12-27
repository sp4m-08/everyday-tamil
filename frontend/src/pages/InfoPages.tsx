import type { ReactNode } from "react";
import { ArrowLeft, Coffee } from "lucide-react";
import { Link } from "react-router-dom";
import { ScallopedBadge } from "../components/PlayfulAccents";
import { SiteFooter } from "../components/SiteFooter";
import { usePageMeta } from "../hooks/usePageMeta";

interface InfoLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

function InfoLayout({ title, subtitle, children }: InfoLayoutProps) {
  return (
    <div className="flex min-h-[100svh] flex-col overflow-x-hidden bg-[#fffaf0] text-[#0d4f20]">
      <header className="pt-hero-canvas pt-grainy relative border-b-2 border-[#0d4f20]/15 pb-6 sm:pb-8">
        <div className="relative z-10 mx-auto flex w-full max-w-4xl items-center justify-between gap-3 px-4 py-3 sm:px-8 sm:py-4">
          <Link
            to="/"
            aria-label="Everyday Tamil home"
            className="group inline-flex items-center gap-2.5 focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-[#3b1d0a]"
          >
            <ScallopedBadge
              size={48}
              className="h-9 w-9 drop-shadow-[0_4px_0_rgba(13,79,32,0.3)] transition-transform duration-300 group-hover:-rotate-12 group-hover:scale-105 sm:h-11 sm:w-11"
            />
            <span className="pt-display text-sm font-extrabold tracking-[0.04em] text-[#0d4f20] uppercase">
              Everyday Tamil
            </span>
          </Link>

          <Link
            to="/"
            className="pt-pill pt-pill-interactive inline-flex items-center gap-1.5 rounded-full bg-[#fffaf0] px-3.5 py-1.5 text-xs font-extrabold tracking-[0.04em] text-[#0d4f20] uppercase focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b1d0a]"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="pt-display">Back</span>
          </Link>
        </div>

        <div className="relative z-10 mx-auto mt-2 w-full max-w-4xl px-4 sm:px-8">
          <h1 className="pt-display text-3xl font-black tracking-tight text-[#0d4f20] uppercase sm:text-4xl">
            {title}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm font-medium text-[#0d4f20]/80 sm:text-base">
            {subtitle}
          </p>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-8 sm:py-10">
        <article className="pt-card space-y-6 rounded-2xl bg-[#fffdf4] p-5 text-sm leading-relaxed text-[#0d4f20]/90 sm:p-8 sm:text-[15px]">
          {children}
        </article>
      </main>

      <SiteFooter variant="paper" />
    </div>
  );
}

function Section({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section className="space-y-2 border-b border-[#0d4f20]/10 pb-5 last:border-b-0 last:pb-0">
      <h2 className="pt-display text-base font-extrabold tracking-[0.02em] text-[#0d4f20] uppercase sm:text-lg">
        {heading}
      </h2>
      {children}
    </section>
  );
}

export function AboutPage() {
  usePageMeta({
    title: "About & Contact | Everyday Tamil",
    description:
      "Why Everyday Tamil exists, what is included in the free spoken Tamil guide and translator, and how to contact us.",
    canonicalPath: "/about",
  });

  return (
    <InfoLayout
      title="About Everyday Tamil"
      subtitle="Spoken street Tamil built for newcomers, students, travelers, and workers living in Tamil Nadu."
    >
      <Section heading="Why this exists">
        <p>
          Standard translation apps often return formal, textbook Tamil that nobody actually uses
          with auto drivers, shopkeepers, or neighbors. Everyday Tamil focuses on polite, natural{" "}
          <strong>spoken Tamil</strong> (<em>neenga</em> register) that you can listen to, read in
          English letters, or show straight on your phone screen.
        </p>
      </Section>

      <Section heading="What you get for free">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Live spoken-Tamil translator</strong> with voice input (browser microphone),
            English-letter pronunciation, Tamil script, and voice audio playback.
          </li>
          <li>
            <strong>50 essential words &amp; 50 everyday phrases</strong> across greetings, food,
            travel, shopping, numbers, emergencies, daily life, and time.
          </li>
          <li>
            <strong>Normal (1x) and Slow (0.75x) audio</strong>, full-screen Tap-to-Show cards,
            pins, personal notes, and optional offline audio saving (~2 MB).
          </li>
        </ul>
      </Section>

      <Section heading="Try it now">
        <div className="flex flex-wrap gap-2.5 pt-1">
          <Link
            to="/"
            className="pt-display inline-flex items-center rounded-full border-2 border-[#0d4f20] bg-[#c9f227] px-4 py-2 text-xs font-extrabold tracking-[0.04em] text-[#0d4f20] uppercase shadow-[0_3px_0_#0d4f20] transition-transform hover:-translate-y-0.5"
          >
            Open Translator
          </Link>
          <Link
            to="/learn"
            className="pt-display inline-flex items-center rounded-full border-2 border-[#0d4f20] bg-[#ffd51f] px-4 py-2 text-xs font-extrabold tracking-[0.04em] text-[#3b1d0a] uppercase shadow-[0_3px_0_#0d4f20] transition-transform hover:-translate-y-0.5"
          >
            50 Words &amp; Phrases
          </Link>
          <a
            href="https://buymeacoffee.com/saunokroy"
            target="_blank"
            rel="noopener noreferrer"
            className="pt-display inline-flex items-center gap-1.5 rounded-full border-2 border-[#0d4f20] bg-[#fffaf0] px-4 py-2 text-xs font-extrabold tracking-[0.04em] text-[#3b1d0a] uppercase shadow-[0_3px_0_#0d4f20] transition-transform hover:-translate-y-0.5"
          >
            <Coffee className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Buy me a coffee</span>
          </a>
        </div>
      </Section>

      <Section heading="Contact">
        <p>
          Everyday Tamil is built and maintained by <strong>Saunok Roy</strong>. Spot a wrong
          pronunciation, missing phrase, or bug? Email{" "}
          <a
            href="mailto:roysaunok@gmail.com"
            className="font-bold underline decoration-[#ffd51f] decoration-2 underline-offset-2 hover:text-[#3b1d0a]"
          >
            roysaunok@gmail.com
          </a>{" "}
          or connect on{" "}
          <a
            href="https://www.linkedin.com/in/saunok-roy/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold underline decoration-[#ffd51f] decoration-2 underline-offset-2 hover:text-[#3b1d0a]"
          >
            LinkedIn
          </a>
          .
        </p>
      </Section>
    </InfoLayout>
  );
}

export function PrivacyPage() {
  usePageMeta({
    title: "Privacy Policy | Everyday Tamil",
    description:
      "How Everyday Tamil handles local browser data, live translation and voice requests, suggestions, and Google AdSense cookies.",
    canonicalPath: "/privacy",
  });

  return (
    <InfoLayout
      title="Privacy Policy"
      subtitle="Last updated: December 27, 2026"
    >
      <Section heading="No accounts required">
        <p>
          Everyday Tamil does not require signup, login, passwords, or payment details. We do not
          ask for your name, phone number, or email address to use the translator or phrasebook.
        </p>
      </Section>

      <Section heading="Data stored on your device">
        <p>
          Pinned items, personal notes, and optional offline audio files are saved only in your
          browser (<code>localStorage</code> and Cache Storage) so the site loads quickly and works
          offline. Clearing your browser site data removes them immediately.
        </p>
      </Section>

      <Section heading="Translation, voice input & audio">
        <p>
          When you submit text in the translator or tap the speaker icon, your request is sent to
          our API (<code>api.everydaytamil.in</code>) and processed by <strong>Sarvam AI</strong>{" "}
          to return spoken Tamil text or MP3 audio. Common results may be temporarily cached to keep
          responses fast. Voice typing uses your browser&rsquo;s built-in speech recognition API
          when available.
        </p>
      </Section>

      <Section heading="Suggestions">
        <p>
          If you submit a missing word or phrase using the <strong>+ Suggest</strong> form, only
          the text you enter is saved in our database so we can review it for future updates. Do not
          include personal or sensitive information in suggestions.
        </p>
      </Section>

      <Section heading="Cookies & Google AdSense">
        <p>
          Everyday Tamil uses third-party advertising services, including{" "}
          <strong>Google AdSense</strong>, to keep the site free. Third-party vendors, including
          Google, use cookies to serve ads based on your prior visits to this website or other
          websites. Google&rsquo;s use of advertising cookies enables it and its partners to serve
          ads based on your visit to this site and/or other sites on the Internet.
        </p>
        <p>
          You can opt out of personalized advertising by visiting{" "}
          <a
            href="https://adssettings.google.com"
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold underline decoration-[#ffd51f] decoration-2 underline-offset-2 hover:text-[#3b1d0a]"
          >
            Google Ads Settings
          </a>
          , or opt out of third-party vendor cookies for personalized ads at{" "}
          <a
            href="https://www.aboutads.info"
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold underline decoration-[#ffd51f] decoration-2 underline-offset-2 hover:text-[#3b1d0a]"
          >
            www.aboutads.info
          </a>
          .
        </p>
      </Section>

      <Section heading="Hosting & security logs">
        <p>
          Our site and API run on Cloudflare and Render. Like most web hosts, standard server logs
          (such as IP address, browser type, and request timestamp) may be processed briefly for
          security, abuse prevention, and rate limiting.
        </p>
      </Section>

      <Section heading="Contact">
        <p>
          Questions about this policy or want a submitted suggestion removed? Email{" "}
          <a
            href="mailto:roysaunok@gmail.com"
            className="font-bold underline decoration-[#ffd51f] decoration-2 underline-offset-2 hover:text-[#3b1d0a]"
          >
            roysaunok@gmail.com
          </a>
          .
        </p>
      </Section>
    </InfoLayout>
  );
}
