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
const landingNoscript = `<noscript><main><h1>Everyday Tamil — Know Enough Tamil to Get By</h1><p>50 everyday spoken Tamil words and 50 phrases for living in Tamil Nadu with real voice audio.</p><a href="/learn">Browse 50 Words &amp; 50 Phrases</a></main></noscript>`;
const updatedRootHtml = baseHtml.replace(
  '<div id="root"></div>',
  `<div id="root"></div>${landingNoscript}`,
);
fs.writeFileSync(indexPath, updatedRootHtml, "utf8");

// 2. Emit /learn/index.html with route-specific SEO meta + crawlable content
const learnTitle = "50 Most Important Spoken Tamil Words & Phrases | Everyday Tamil";
const learnDesc =
  "Browse 50 everyday spoken Tamil words and 50 street phrases with English pronunciation, example sentences, and normal/slow audio for living in Tamil Nadu.";

const learnHtml = baseHtml
  .replace(/<title>.*?<\/title>/, `<title>${learnTitle}</title>`)
  .replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
    `<meta name="description" content="${learnDesc}" />`,
  )
  .replace(
    '<link rel="canonical" href="https://everydaytamil.in/" />',
    '<link rel="canonical" href="https://everydaytamil.in/learn" />',
  )
  .replace(
    '<meta property="og:url" content="https://everydaytamil.in/" />',
    '<meta property="og:url" content="https://everydaytamil.in/learn" />',
  )
  .replace(
    '<meta property="og:title" content="Everyday Tamil — Know Enough Tamil to Get By" />',
    `<meta property="og:title" content="${learnTitle}" />`,
  )
  .replace(
    '<div id="root"></div>',
    `<div id="root"></div><noscript>${buildLearnFallbackHtml()}</noscript>`,
  );

const learnDir = path.join(distDir, "learn");
fs.mkdirSync(learnDir, { recursive: true });
fs.writeFileSync(path.join(learnDir, "index.html"), learnHtml, "utf8");
console.log("SEO prerender complete: /index.html and /learn/index.html");
