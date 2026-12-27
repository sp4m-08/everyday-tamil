import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { LandingPage } from "./pages/LandingPage";

const LearnPage = lazy(() =>
  import("./pages/LearnPage").then((m) => ({ default: m.LearnPage })),
);
const AboutPage = lazy(() =>
  import("./pages/InfoPages").then((m) => ({ default: m.AboutPage })),
);
const PrivacyPage = lazy(() =>
  import("./pages/InfoPages").then((m) => ({ default: m.PrivacyPage })),
);

function RouteFallback() {
  return (
    <div className="grid min-h-[100svh] place-items-center bg-[#fffaf0] text-sm font-bold text-[#0d4f20]">
      Loading Everyday Tamil...
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/learn" element={<LearnPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
