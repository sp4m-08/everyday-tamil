import fs from "node:fs";
import path from "node:path";

const distDir = path.resolve(process.cwd(), "dist");
const indexPath = path.join(distDir, "index.html");

if (!fs.existsSync(indexPath)) {
  throw new Error(`Missing built index.html at ${indexPath}`);
}

const baseHtml = fs.readFileSync(indexPath, "utf8");

function buildLearnFallbackHtml() {
  const seedWordsPath = path.resolve(process.cwd(), "../seed/words.json");
  const seedPhrasesPath = path.resolve(process.cwd(), "../seed/phrases.json");
  if (!fs.existsSync(seedWordsPath) || !fs.existsSync(seedPhrasesPath)) {
    return `
      <main>
        <h1>50 Most Important Spoken Tamil Words and Phrases</h1>
        <p>Learn everyday spoken Tamil for living in Tamil Nadu with English pronunciation and native audio.</p>
      </main>`;
  }

  const words = JSON.parse(fs.readFileSync(seedWordsPath, "utf8"));
  const phrases = JSON.parse(fs.readFileSync(seedPhrasesPath, "utf8"));

  const wordRows = words
    .map(
      (w) =>
        `<li><strong>${escapeHtml(w.english)}</strong> — ${escapeHtml(w.romanized)} (${escapeHtml(w.pronunciation)}) — ${escapeHtml(w.tamil)}</li>`,
    )
    .join("");
  const phraseRows = phrases
    .map(
      (p) =>
        `<li><strong>${escapeHtml(p.english)}</strong> — ${escapeHtml(p.pronunciation)} — ${escapeHtml(p.tamil)}</li>`,
    )
    .join("");

  return `
    <main>
      <h1>50 Most Important Spoken Tamil Words &amp; Phrases</h1>
      <p>Spoken Tamil with English-letter pronunciation and audio for everyday life in Tamil Nadu.</p>
      <section><h2>50 Spoken Tamil Words</h2><ul>${wordRows}</ul></section>
      <section><h2>50 Spoken Tamil Phrases</h2><ul>${phraseRows}</ul></section>
    </main>`;
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// 1. Add crawlable <noscript> content to /index.html
const landingNoscript = `<noscript><main><h1>Everyday Spoken Tamil</h1><p>Speak or type in English to get natural spoken Tamil you can Listen, Read or Show — plus 50 essential words and 50 everyday phrases with voice audio. Free, no login.</p><a href="/learn">Browse 50 Words &amp; 50 Phrases</a></main></noscript>`;
const updatedRootHtml = baseHtml.replace(
  '<div id="root"></div>',
  `<div id="root"></div>${landingNoscript}`,
);
fs.writeFileSync(indexPath, updatedRootHtml, "utf8");

function writeStaticPage({ slug, title, description, noscriptHtml }) {
  const html = baseHtml
    .replace(/<title>.*?<\/title>/, `<title>${escapeHtml(title)}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
      `<meta name="description" content="${escapeHtml(description)}" />`,
    )
    .replace(
      '<link rel="canonical" href="https://everydaytamil.in/" />',
      `<link rel="canonical" href="https://everydaytamil.in/${slug}" />`,
    )
    .replace(
      '<meta property="og:url" content="https://everydaytamil.in/" />',
      `<meta property="og:url" content="https://everydaytamil.in/${slug}" />`,
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/,
      `<meta property="og:title" content="${escapeHtml(title)}" />`,
    )
    .replace('<div id="root"></div>', `<div id="root"></div><noscript>${noscriptHtml}</noscript>`);

  const dir = path.join(distDir, slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), html, "utf8");
}

// 2. Emit route-specific static HTML with crawlable <noscript> content
writeStaticPage({
  slug: "learn",
  title: "50 Most Important Spoken Tamil Words & Phrases | Everyday Tamil",
  description:
    "Browse 50 everyday spoken Tamil words and 50 street phrases with English pronunciation, example sentences, and normal/slow audio for living in Tamil Nadu.",
  noscriptHtml: buildLearnFallbackHtml(),
});

writeStaticPage({
  slug: "about",
  title: "About & Contact | Everyday Tamil",
  description:
    "Why Everyday Tamil exists, what is included in the free spoken Tamil guide and translator, and how to contact us.",
  noscriptHtml: `<main><h1>About Everyday Tamil</h1><p>Everyday Tamil focuses on polite, natural spoken Tamil for newcomers, students, travelers, and workers living in Tamil Nadu, with live translation, voice audio, and 50 essential words and phrases.</p><p>Contact: <a href="mailto:roysaunok@gmail.com">roysaunok@gmail.com</a></p></main>`,
});

writeStaticPage({
  slug: "privacy",
  title: "Privacy Policy | Everyday Tamil",
  description:
    "How Everyday Tamil handles local browser data, live translation and voice requests, suggestions, and Google AdSense cookies.",
  noscriptHtml: `<main><h1>Privacy Policy</h1><p>Last updated: December 27, 2026.</p><p>Everyday Tamil requires no login. Pins, notes, and offline audio stay in your browser. Translation and audio requests are sent to Sarvam AI via api.everydaytamil.in.</p><p>Third-party vendors, including Google AdSense, use cookies to serve ads based on prior visits. Opt out at Google Ads Settings (https://adssettings.google.com) or https://www.aboutads.info.</p><p>Contact: <a href="mailto:roysaunok@gmail.com">roysaunok@gmail.com</a></p></main>`,
});

console.log("SEO prerender complete: /index.html, /learn, /about, and /privacy");
