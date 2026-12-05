import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  FileSearch2,
  History,
  Image,
  Info,
  Link2,
  LoaderCircle,
  LogOut,
  MessageSquareText,
  Newspaper,
  Search,
  ShieldAlert,
  Sparkles,
  Type,
  X,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Login from "./Login.jsx";
import { CardSticky, ContainerScroll } from "./components/ui/cards-stack.jsx";
import LoadingState from "./components/ui/loading-state.jsx";
import { auth, firebaseConfigured } from "./firebase";

const AsteroidBeltPlanet = lazy(() => import("./components/ui/asteroid-belt-planet"));

const EMPTY_SAMPLE = [
  {
    id: "clickbait",
    title: "Clickbait",
    detail: "Sensational claims",
    text: "BREAKING: Doctors hate this one simple trick! This miracle drink cures every disease overnight, and hospitals are hiding the truth.",
  },
  {
    id: "out-of-context-stat",
    title: "Out-of-context stat",
    detail: "Missing poll details",
    text: "A viral post says 9 out of 10 people support the new policy. The post does not name a poll, explain who was surveyed, or give a date.",
  },
  {
    id: "satire",
    title: "Satire",
    detail: "Opinion & satire cues",
    text: "The Moon has officially filed a noise complaint against Earth, saying the planet's late-night ocean waves are keeping it awake.",
  },
  {
    id: "verified-news",
    title: "Established reporting",
    detail: "Source-backed report",
    text: "NASA's Perseverance rover landed in Jezero Crater on Mars on February 18, 2021.",
  },
];

const SIGNALS = [
  ["sensational_tone", "Sensational tone", "How strongly the language leans on urgency or emotional framing"],
  ["unverified_claims", "Unverified claims", "Factual assertions that would benefit from independent checking"],
  ["source_attribution", "Source attribution", "Whether the text names traceable sources or evidence"],
  ["context_completeness", "Context completeness", "Whether dates, scope, and surrounding context are present"],
];

const LOADING_PIPELINE_STAGES = [
  { stage: "Input Normalizer", detail: "Preparing and validating the submission." },
  { stage: "Claim Extractor", detail: "Finding claims that can be checked." },
  { stage: "Cache Lookup", detail: "Checking for previously analyzed claims." },
  { stage: "Fact-Check Lookup", detail: "Searching independent fact-check references." },
  { stage: "Evidence Retriever", detail: "Gathering supporting context and sources." },
  { stage: "Judge", detail: "Assessing claims against the available evidence." },
  { stage: "Verifier", detail: "Running an optional second-pass review." },
  { stage: "Aggregator + Store", detail: "Assembling the report and saving the run." },
];

const CATEGORY_STYLE = {
  "Low Risk Indicators": "border-sky-400/30 bg-sky-400/[.06] text-sky-200",
  "Needs Context": "border-amber-400/30 bg-amber-400/[.06] text-amber-200",
  "High Misinformation Indicators": "border-orange-400/30 bg-orange-400/[.06] text-orange-200",
  "Satire / Opinion": "border-violet-400/30 bg-violet-400/[.06] text-violet-200",
};

function AnalysisPipelinePanel({ loading, record }) {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [stageDurations, setStageDurations] = useState([]);

  useEffect(() => {
    if (!loading) {
      setElapsedMs(0);
      setStageDurations([]);
      return undefined;
    }

    const startedAt = performance.now();
    const durations = LOADING_PIPELINE_STAGES.map(() => 1200 + Math.random() * 2600);
    setStageDurations(durations);
    setElapsedMs(0);

    const timer = setInterval(() => {
      setElapsedMs(performance.now() - startedAt);
    }, 100);
    return () => clearInterval(timer);
  }, [loading]);

  const activeStageIndex = useMemo(() => {
    let remaining = elapsedMs;
    for (let index = 0; index < stageDurations.length; index += 1) {
      if (remaining < stageDurations[index] || index === stageDurations.length - 1) return index;
      remaining -= stageDurations[index];
    }
    return 0;
  }, [elapsedMs, stageDurations]);

  if (!loading && !record?.pipeline?.length) return null;

  const stages = loading ? LOADING_PIPELINE_STAGES : record.pipeline;
  const totalTokens = (record?.metrics?.input_tokens || 0) + (record?.metrics?.output_tokens || 0);

  return (
    <section className="analysis-pipeline silver-glow-card" aria-label="Analysis pipeline">
      <header className="analysis-pipeline__header">
        <div className="analysis-pipeline__heading">
          <span className="analysis-pipeline__icon"><FileSearch2 size={16} aria-hidden="true" /></span>
          <div>
            <h2>Analysis pipeline</h2>
            <p>{loading ? "Stage timings finalize when the report returns." : `${stages.length} processing stages`}</p>
          </div>
        </div>
        {loading ? (
          <LoadingState
            key={activeStageIndex}
            label={LOADING_PIPELINE_STAGES[activeStageIndex]?.stage || "Processing"}
            variant={["Drive", "Dots", "Orbit"][activeStageIndex % 3]}
          />
        ) : (
          <div className="analysis-pipeline__metrics">
            <Clock3 size={13} aria-hidden="true" />
            <span>
              {Number.isFinite(record?.metrics?.latency_ms) ? `${record.metrics.latency_ms} ms` : "Timing unavailable"}
              {totalTokens > 0 ? ` · ${totalTokens} tokens` : ""}
              {record?.metrics?.estimated_cost_usd != null ? ` · $${record.metrics.estimated_cost_usd}` : ""}
            </span>
          </div>
        )}
      </header>
      {loading && (
        <p className="analysis-pipeline__note">
          The active stage is an estimated visual timeline; completed rows below use server timings.
        </p>
      )}
      <ol className="analysis-pipeline__steps">
        {stages.map((step, index) => {
          const isCurrent = loading && index === activeStageIndex;
          const isEstimatedComplete = loading && index < activeStageIndex;
          const actualComplete = !loading;
          const status = loading
            ? isCurrent ? "Working" : isEstimatedComplete ? "Passed · estimate" : "Queued"
            : `${step.status} · ${Number.isFinite(step.duration_ms) ? `${step.duration_ms} ms` : "timing unavailable"}`;

          return (
            <li
              key={`${step.stage}-${index}`}
              className={`analysis-pipeline__step${isCurrent ? " is-current" : ""}${actualComplete || isEstimatedComplete ? " is-complete" : ""}`}
            >
              <span className="analysis-pipeline__number">{index + 1}</span>
              <div className="analysis-pipeline__step-copy">
                <div className="analysis-pipeline__step-heading">
                  <span>{step.stage}</span>
                  <span className="analysis-pipeline__status">{status}</span>
                </div>
                <p>{loading ? step.detail : step.detail || "No stage details provided."}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function formatTime(value) {
  if (!value) return "";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

async function parseApiResponse(response, serviceName) {
  const body = await response.text();
  if (!body.trim()) {
    throw new Error(`${serviceName} returned an empty response (HTTP ${response.status}).`);
  }

  try {
    return JSON.parse(body);
  } catch {
    throw new Error(`${serviceName} returned an invalid JSON response (HTTP ${response.status}).`);
  }
}

function IconButton({ label, children, onClick, className = "" }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-900/[.06] text-slate-300 transition hover:border-slate-500 hover:bg-slate-800/25 hover:text-white ${className}`}
    >
      {children}
    </button>
  );
}

function HighlightedText({ text, claims, selectedQuote, onSelect }) {
  const matches = useMemo(() => {
    const unique = [...new Set((claims || []).map((claim) => claim.quote).filter(Boolean))]
      .sort((a, b) => b.length - a.length);
    const result = [];
    let cursor = 0;
    while (cursor < text.length) {
      const candidates = unique
        .map((quote) => ({ quote, index: text.indexOf(quote, cursor) }))
        .filter((match) => match.index >= 0)
        .sort((a, b) => a.index - b.index || b.quote.length - a.quote.length);
      if (!candidates.length) {
        result.push({ text: text.slice(cursor) });
        break;
      }
      const next = candidates[0];
      if (next.index > cursor) result.push({ text: text.slice(cursor, next.index) });
      result.push({ quote: next.quote });
      cursor = next.index + next.quote.length;
    }
    return result;
  }, [text, claims]);

  if (!text) return <p className="text-sm leading-7 text-slate-500">Your submitted text will appear here with exact passages highlighted.</p>;
  return (
    <p className="editorial whitespace-pre-wrap text-[19px] leading-[1.85] text-slate-200">
      {matches.map((part, index) =>
        part.quote ? (
          <button
            key={`${part.quote}-${index}`}
            type="button"
            className="claim-highlight"
            aria-pressed={selectedQuote === part.quote}
            onClick={() => onSelect(part.quote)}
          >
            {part.quote}
          </button>
        ) : (
          <span key={`text-${index}`}>{part.text}</span>
        ),
      )}
    </p>
  );
}

function Dashboard({ user }) {
  const prefersReducedMotion = useReducedMotion();
  const [inputMode, setInputMode] = useState("text");
  const [article, setArticle] = useState("");
  const [articleUrl, setArticleUrl] = useState("");
  const [imagePreview, setImagePreview] = useState("");
  const [ocrLoading, setOcrLoading] = useState(false);
  const [record, setRecord] = useState(null);
  const [selectedQuote, setSelectedQuote] = useState("");
  const [loading, setLoading] = useState(false);
  const [reportProgress, setReportProgress] = useState(0);
  const [reportExpanded, setReportExpanded] = useState(true);
  const [error, setError] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [health, setHealth] = useState(null);

  const sampleCases = useMemo(() => EMPTY_SAMPLE, []);
  const analysis = record?.analysis;
  const selectedClaim = analysis?.claims?.find((claim) => claim.quote === selectedQuote);
  const factCheckStage = record?.pipeline?.find((step) => step.stage === "Fact-Check Lookup");
  const evidenceStage = record?.pipeline?.find((step) => step.stage === "Evidence Retriever");

  function lookupStatus(stage) {
    if (!stage || stage.status === "skipped") return "not configured";
    if (stage.status === "completed") return "results found";
    if (stage.status === "cached" || stage.status === "hit") return "cached";
    return "no results or temporarily unavailable";
  }

  function updateReportProgress(event) {
    const element = event.currentTarget;
    const maxScroll = element.scrollHeight - element.clientHeight;
    setReportProgress(maxScroll > 0 ? Math.round((element.scrollTop / maxScroll) * 100) : 0);
  }

  useEffect(() => {
    setReportProgress(0);
  }, [record?.id]);

  useEffect(() => {
    fetch("/api/health")
      .then((response) => {
        if (!response.ok) throw new Error("API unavailable");
        return parseApiResponse(response, "Health check");
      })
      .then(setHealth)
      .catch(() => setHealth({ status: "offline", live_model_configured: false }));
  }, []);

  useEffect(() => () => {
    if (imagePreview) URL.revokeObjectURL(imagePreview);
  }, [imagePreview]);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const response = await fetch("/api/history");
      if (!response.ok) throw new Error("History could not be loaded.");
      const payload = await parseApiResponse(response, "History service");
      if (!Array.isArray(payload)) throw new Error("History service returned an invalid response.");
      setHistory(payload);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (historyOpen) loadHistory();
  }, [historyOpen, loadHistory]);

  async function runAnalysis(text = article, sourceType = inputMode) {
    const trimmed = text.trim();
    if (sourceType === "url" ? !articleUrl.trim() : !trimmed) {
      setError(sourceType === "url" ? "Paste an article URL to begin your analysis." : "Add text or upload an image to begin your analysis.");
      return;
    }
    if (sourceType !== "url") setArticle(trimmed);
    setLoading(true);
    setReportExpanded(true);
    setError("");
    setSelectedQuote("");
    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          sourceType === "url"
            ? { url: articleUrl.trim(), input_type: "url" }
            : { text: trimmed, input_type: sourceType },
        ),
      });
      const payload = await parseApiResponse(response, "Analysis service");
      if (!response.ok) throw new Error(payload?.detail || "Analysis could not be completed.");
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw new Error("Analysis service returned an invalid response.");
      }
      setReportProgress(0);
      setRecord(payload);
      setArticle(payload.text || trimmed);
      if (historyOpen) loadHistory();
    } catch (requestError) {
      setError(requestError.message || "Could not reach the analysis service. Check that the backend is running.");
    } finally {
      setLoading(false);
    }
  }

  async function handleImageUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = "";
    setError("");
    if (!file.type.startsWith("image/")) {
      setError("Choose an image file to extract text.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError("Image must be 8 MB or smaller.");
      return;
    }

    setInputMode("image");
    setArticle("");
    setImagePreview(URL.createObjectURL(file));
    setOcrLoading(true);
    try {
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker("eng");
      try {
        const { data } = await worker.recognize(file);
        const extracted = data.text.trim().slice(0, 20_000);
        if (!extracted) throw new Error("No readable text was found in that image.");
        setArticle(extracted);
      } finally {
        await worker.terminate();
      }
    } catch (ocrError) {
      setError(ocrError.message || "Image text extraction failed. Try a clearer image.");
    } finally {
      setOcrLoading(false);
    }
  }

  async function handleSignOut() {
    try {
      await signOut(auth);
    } catch (signOutError) {
      setError(`Could not sign out: ${signOutError.message}`);
    }
  }

  function chooseSample(sample) {
    setInputMode("text");
    setArticle(sample.text);
    runAnalysis(sample.text, "text");
  }

  async function openHistoryItem(item) {
    setHistoryOpen(false);
    setLoading(true);
    setReportExpanded(true);
    setError("");
    try {
      const response = await fetch(`/api/history/${encodeURIComponent(item.id)}`);
      const payload = await parseApiResponse(response, "History service");
      if (!response.ok) throw new Error(payload?.detail || "This saved analysis could not be loaded.");
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw new Error("History service returned an invalid response.");
      }
      setReportProgress(0);
      setRecord(payload);
      setArticle(payload.text);
      setArticleUrl(payload.source_url || "");
      setInputMode(payload.input_type === "url" || payload.input_type === "image" ? payload.input_type : "text");
      setSelectedQuote("");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  const riskStyle = CATEGORY_STYLE[analysis?.category] || CATEGORY_STYLE["Needs Context"];
  const certaintyAvailable = analysis?.source !== "Heuristic fallback" && Number.isFinite(analysis?.certainty);
  const certaintyValue = certaintyAvailable
    ? Math.max(0, Math.min(100, analysis.certainty))
    : null;
  const evidenceSources = Array.isArray(analysis?.claims)
    ? [...new Map(
      analysis.claims
        .flatMap((claim) => Array.isArray(claim.sources) ? claim.sources : [])
        .filter((source) => source && typeof source.url === "string" && source.url)
        .map((source) => [source.url, source]),
    ).values()]
    : [];
  const liveConnected = analysis?.source === "NVIDIA NIM";
  const serviceLabel = health?.status !== "ok"
    ? "API offline"
    : liveConnected
      ? "NVIDIA Nemotron Ultra 3 Connected"
      : analysis?.source === "Heuristic fallback"
        ? "Heuristic fallback"
        : analysis?.source === "Claim cache"
          ? "Cached claim assessment"
          : analysis?.source === "Pre-cached sample analysis"
            ? "Pre-cached sample"
        : health.live_model_configured
          ? "NVIDIA NIM configured"
          : "Heuristic mode";
  const canAnalyze = inputMode === "url" ? Boolean(articleUrl.trim()) : Boolean(article.trim());

  return (
    <div className="dashboard-ui relative isolate min-h-screen bg-ink text-slate-100">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <Suspense
          fallback={
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_68%_34%,rgba(148,163,184,.16),transparent_38%)]" />
          }
        >
          <AsteroidBeltPlanet
            height="100%"
            className="h-full w-full opacity-100"
            interactive={false}
            shatter={false}
            renderScale={0.48}
            params={{
              background: "#050505",
              ink: "#f5f5f5",
              center: [0.5, 0.56],
              size: 0.9,
              rocks: 1100,
              speed: 0.22,
              stipple: "dither",
              stippleSize: 1.5,
              stars: 0.55,
              grain: 0.3,
              exposure: 0.82,
              seed: 7,
            }}
            aria-label="Animated asteroid belt background"
          />
        </Suspense>
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,.02),rgba(0,0,0,.04))]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,transparent,rgba(0,0,0,.04)_82%)]" />
      </div>

      <header className="sticky top-0 z-30 border-b border-slate-700/70 bg-ink/[.06] backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-7 lg:px-10">
          <a href="#" className="flex items-center gap-3 text-inherit no-underline" aria-label="IsFake home">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/25 bg-amber-400/[.06] text-amber-300">
              <FileSearch2 size={20} aria-hidden="true" />
            </span>
            <span>
              <span className="block text-[15px] font-bold tracking-wide">Is<span className="text-amber-400">Fake</span></span>
              <span className="mono block text-[9px] uppercase tracking-[.2em] text-slate-500">Forensic newsroom</span>
            </span>
          </a>

          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden max-w-40 truncate text-xs text-slate-400 md:block">{user.email}</span>
            <span className={`hidden items-center gap-2 rounded-full border px-3 py-2 text-[10px] font-semibold sm:inline-flex ${liveConnected ? "border-sky-400/25 bg-sky-400/[.06] text-sky-200" : "border-slate-700 bg-slate-800/[.06] text-slate-300"}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${liveConnected ? "bg-sky-400 shadow-[0_0_10px_#e5e5e5]" : "bg-amber-400"}`} />
              {serviceLabel}
            </span>
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/[.06] px-3 text-sm text-slate-200 transition hover:border-slate-500 hover:bg-slate-800/25"
            >
              <History size={16} aria-hidden="true" />
              <span className="hidden sm:inline">History</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              aria-label="Sign out"
              title="Sign out"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-900/[.06] text-slate-300 transition hover:border-slate-500 hover:bg-slate-800/25 hover:text-white"
            >
              <LogOut size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-[1600px] px-4 pb-14 pt-7 sm:px-7 lg:px-10 lg:pt-10">
        <section aria-labelledby="sample-heading" className="mb-7">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="mono text-[9px] uppercase tracking-[.2em] text-slate-500">Quick start</p>
              <h2 id="sample-heading" className="mt-1 text-sm font-semibold text-slate-100">Explore a sample</h2>
            </div>
            <span className="text-[10px] text-slate-500">One click runs a complete analysis</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {sampleCases.map((sample) => (
              <button
                key={sample.id}
                type="button"
                aria-label={`Analyze sample: ${sample.title}`}
                onClick={() => chooseSample(sample)}
                disabled={loading}
                className="silver-glow-card group flex min-h-[62px] items-center gap-3 rounded-xl border border-slate-700/75 bg-white/[.30] px-3.5 text-left backdrop-blur-none transition duration-200 hover:border-amber-300/35 hover:bg-white/[.35] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 disabled:cursor-wait disabled:opacity-60"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-300/15 bg-amber-300/[.06] text-amber-200 transition group-hover:border-amber-300/30 group-hover:bg-amber-300/10">
                  <Sparkles size={15} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-slate-100">{sample.title}</span>
                  <span className="mt-0.5 block truncate text-[10px] text-slate-500">{sample.detail}</span>
                </span>
                <ArrowUpRight size={14} className="shrink-0 text-slate-600 transition group-hover:text-amber-200" aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>

        {error && (
          <div role="alert" className="silver-glow-card mb-5 flex items-center gap-3 rounded-xl border border-orange-400/30 bg-white/[.30] px-4 py-3 text-sm text-orange-100">
            <AlertCircle size={17} className="shrink-0 text-orange-300" aria-hidden="true" />
            <span>{error}</span>
            <button type="button" className="ml-auto rounded p-1 text-orange-200 hover:text-white" aria-label="Dismiss error" onClick={() => setError("")}><X size={16} /></button>
          </div>
        )}

        <div className="grid items-start gap-5 xl:grid-cols-[minmax(350px,.84fr)_minmax(0,1.16fr)] xl:gap-6">
          <div className="min-w-0 space-y-5">
          <section className="silver-glow-card overflow-hidden rounded-2xl border border-slate-700/80 bg-white/[.30] shadow-none backdrop-blur-none">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800/[.06] text-slate-300"><Newspaper size={16} aria-hidden="true" /></span>
                <div>
                  <h2 className="text-sm font-semibold text-slate-100">Source material</h2>
                  <p className="text-[11px] text-slate-500">Paste a news story, headline, or social post</p>
                </div>
              </div>
              <span className="mono text-[10px] text-slate-500">{(inputMode === "url" ? articleUrl.length : article.length).toLocaleString()} / 20,000</span>
            </div>
            <div className="p-4 sm:p-5">
              <div role="group" aria-label="Choose submission type" className="mb-4 grid grid-cols-3 gap-1 rounded-xl border border-slate-700/80 bg-neutral-950/[.06] p-1 backdrop-blur-none">
                {[
                  ["text", "Text", Type],
                  ["url", "Article URL", Link2],
                  ["image", "Image OCR", Image],
                ].map(([mode, label, Icon]) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={inputMode === mode}
                    onClick={() => { setInputMode(mode); setError(""); }}
                    className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-2 text-[11px] font-medium transition ${inputMode === mode ? "bg-slate-700/[.2] text-white" : "text-slate-400 hover:bg-slate-800/20 hover:text-slate-200"}`}
                  >
                    <Icon size={14} aria-hidden="true" />{label}
                  </button>
                ))}
              </div>

              {inputMode === "url" ? (
                <div className="space-y-3">
                  <label className="sr-only" htmlFor="article-url">Public article URL</label>
                  <input
                    id="article-url"
                    type="url"
                    value={articleUrl}
                    onChange={(event) => setArticleUrl(event.target.value.slice(0, 2048))}
                    placeholder="https://news-site.example/article"
                    className="min-h-12 w-full rounded-xl border border-slate-700/80 bg-neutral-950/[.06] px-4 text-sm text-slate-100 placeholder:text-slate-300 backdrop-blur-none focus:border-sky-400/60 focus:outline-none focus:ring-2 focus:ring-sky-400/10"
                  />
                  <p className="text-[11px] leading-5 text-slate-500">Fetches public article pages only. Private network links are blocked.</p>
                </div>
              ) : (
                <>
                  {inputMode === "image" && (
                    <div className="silver-glow-card mb-3 rounded-xl border border-slate-700/80 bg-white/[.30] p-3 backdrop-blur-none">
                      <label htmlFor="image-upload" className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-600 px-3 text-xs font-medium text-slate-300 transition hover:border-sky-400/50 hover:bg-sky-400/[.04]">
                        {ocrLoading ? <LoaderCircle size={15} className="animate-spin text-sky-300" aria-hidden="true" /> : <Image size={15} className="text-sky-300" aria-hidden="true" />}
                        {ocrLoading ? "Extracting text in your browser…" : "Choose an image to OCR"}
                      </label>
                      <input id="image-upload" type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={handleImageUpload} disabled={ocrLoading} />
                      {imagePreview && <img src={imagePreview} alt="Selected article image preview" className="mt-3 max-h-40 w-full rounded-lg object-contain" />}
                      <p className="mt-2 text-[10px] leading-4 text-slate-500">English OCR runs locally in your browser. Review the extracted text before analysis.</p>
                    </div>
                  )}
                  <label className="sr-only" htmlFor="article-input">{inputMode === "image" ? "OCR text, editable" : "Article or social post text"}</label>
                  <textarea
                    id="article-input"
                    value={article}
                    onChange={(event) => setArticle(event.target.value.slice(0, 20000))}
                    placeholder={inputMode === "image" ? "Extracted text will appear here. You can edit it before analysis." : "Paste the article or social post here…\n\nInclude the claim and any source or date shown."}
                    rows={inputMode === "image" ? 9 : 8}
                    className="scrollbar-thin min-h-[240px] w-full resize-y rounded-xl border border-slate-700/80 bg-neutral-950/[.06] p-4 text-[14px] leading-7 text-slate-100 placeholder:text-slate-300 backdrop-blur-none focus:border-sky-400/60 focus:outline-none focus:ring-2 focus:ring-sky-400/10"
                  />
                </>
              )}
              <div className="mt-3 flex items-start gap-2 text-[11px] leading-5 text-slate-500">
                <Info size={14} className="mt-0.5 shrink-0 text-slate-400" aria-hidden="true" />
                <p>Risk and context signals only — not a definitive verdict or a replacement for newsroom review.</p>
              </div>
              <button
                type="button"
                disabled={loading || ocrLoading || !canAnalyze}
                onClick={() => runAnalysis(article, inputMode)}
                aria-busy={loading}
                className={`analysis-submit-button silver-glow-card mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-300/40 bg-panel/[.3] px-5 text-sm font-bold text-white shadow-[0_6px_25px_rgba(226,232,240,.12)] transition hover:border-slate-200/70 hover:bg-panel/[.42] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 disabled:cursor-not-allowed disabled:opacity-100 ${loading ? "is-loading" : ""}`}
              >
                {loading ? <LoaderCircle size={17} className="animate-spin" aria-hidden="true" /> : <Search size={17} aria-hidden="true" />}
                {loading ? "Examining the text…" : "Analyze this submission"}
              </button>
              {analysis && (
                <div className="mt-4 flex items-center gap-2 text-[11px] text-slate-500">
                  <Check size={14} className="text-sky-400" aria-hidden="true" />
                  Saved to local analysis history
                </div>
              )}
            </div>
          </section>
          <AnalysisPipelinePanel loading={loading} record={record} />
          </div>

          <section className="min-w-0 space-y-5" aria-live="polite">
            <div className="risk-brief-glass silver-glow-card overflow-hidden rounded-2xl border border-white/25 bg-white/[.08] p-1.5 shadow-[0_22px_70px_rgba(0,0,0,.32)] backdrop-blur-xl">
              <header className="risk-brief-header">
                <div className="risk-brief-header__copy">
                  <div className="mono mb-2 flex items-center gap-2 text-[10px] uppercase tracking-[.16em] text-slate-500">
                    <span className="h-1.5 w-1.5 rounded-full bg-sky-400" /> Analysis brief
                  </div>
                  <h2 className="text-lg font-semibold tracking-tight text-white">Uncertainty &amp; risk signals</h2>
                  <p className="mt-1 text-xs text-slate-500">A reading aid, not a final determination</p>
                  {loading && (
                    <div className="risk-loading-status" role="status">
                      <span className="risk-loading-status__pulse" aria-hidden="true" />
                      <span className="font-semibold">Review in progress</span>
                      <span className="risk-loading-status__detail">Gathering claims and evidence</span>
                    </div>
                  )}
                </div>
                <div className="risk-brief-header__actions">
                  {analysis && (
                    <span className={`risk-brief-category ${riskStyle}`}>
                      {analysis.category}
                    </span>
                  )}
                  {analysis && (certaintyAvailable ? (
                    <div
                      className="risk-brief-confidence"
                      role="meter"
                      aria-label="Assessment certainty"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={certaintyValue}
                      aria-valuetext={`${certaintyValue} out of 100`}
                    >
                      <div className="risk-brief-confidence__label">
                        <span>Assessment certainty</span>
                        <strong>{certaintyValue}<small> / 100</small></strong>
                      </div>
                      <div className="risk-brief-confidence__track">
                        <span style={{ width: `${certaintyValue}%` }} />
                      </div>
                    </div>
                  ) : (
                    <div className="risk-brief-confidence risk-brief-confidence--unavailable">
                      <span>Assessment certainty</span>
                      <strong>Not calibrated</strong>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="risk-brief-toggle"
                    aria-expanded={reportExpanded}
                    aria-label={reportExpanded ? "Collapse analysis report" : "Expand analysis report"}
                    onClick={() => setReportExpanded((expanded) => !expanded)}
                  >
                    <span>{reportExpanded ? "Collapse" : "Expand"}</span>
                    <ChevronDown
                      size={16}
                      className={reportExpanded ? "risk-brief-toggle__icon is-open" : "risk-brief-toggle__icon"}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </header>

              <div
                className={`risk-output-card overflow-hidden rounded-xl transition-colors duration-300 ${
                  reportExpanded ? "border border-white/60 bg-slate-100" : "border border-transparent bg-transparent"
                }`}
              >
                <AnimatePresence initial={false}>
                  {reportExpanded && (
                    <motion.div
                      id="analysis-brief-content"
                      key="analysis-brief-content"
                      className="risk-brief-content"
                      initial={{ height: 0, opacity: 0, y: -8 }}
                      animate={{ height: "auto", opacity: 1, y: 0 }}
                      exit={{ height: 0, opacity: 0, y: -8 }}
                      transition={{
                        duration: prefersReducedMotion ? 0 : 0.36,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                    >
                {analysis ? (
                <>
                  <p role="status" className="risk-report-source-status">
                    {analysis.source === "Heuristic fallback"
                      ? "Heuristic-only result — the live model did not complete."
                      : analysis.source === "Pre-cached sample analysis"
                        ? "Illustrative sample result — not a live fact-check."
                        : analysis.source === "Claim cache"
                          ? "Reused a cached claim assessment."
                          : "Model assessment; it does not prove a claim is accurate."}
                    {" "}Independent sources: Google Fact Check {lookupStatus(factCheckStage)}; trusted-site search {lookupStatus(evidenceStage)}.
                  </p>
                  <div className="risk-report-overview">
                    <p className="risk-report-summary text-sm font-bold leading-6 text-white">{analysis.summary}</p>
                  </div>

                  <div className="risk-report-guide">
                    <div>
                      <div className="risk-report-guide__eyebrow">Field notes / evidence trail</div>
                      <div className="risk-report-guide__title">Read the signals behind this assessment</div>
                    </div>
                    <div className="risk-report-reading">
                      <span className="mono">{reportProgress}%</span>
                      <div
                        className="risk-report-meter"
                        role="progressbar"
                        aria-label="Report reading progress"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={reportProgress}
                      >
                        <span style={{ width: `${reportProgress}%` }} />
                      </div>
                      <span className="risk-report-reading__hint">Scroll to explore</span>
                    </div>
                  </div>

                  <div className="risk-report-grid">
                      <div
                        key={record?.id || "current-analysis"}
                        className="risk-report-scroll"
                        role="region"
                        aria-label="Analysis report details"
                        tabIndex={0}
                        onScroll={updateReportProgress}
                      >
                        <ContainerScroll className="risk-report-card-stack space-y-4 py-1">
                          <CardSticky
                            index={1}
                            incrementY={14}
                            incrementZ={10}
                          >
                            <section className="risk-report-chapter risk-stack-card">
                              <div className="risk-report-chapter__heading">
                                <span className="risk-report-chapter__number">01</span>
                                <div>
                                  <h3>Independent evidence</h3>
                                  <p>{evidenceSources.length} source{evidenceSources.length === 1 ? "" : "s"} · references to review, not proof</p>
                                </div>
                              </div>
                              {evidenceSources.length ? (
                                <div className="mt-4 space-y-2">
                                  {evidenceSources.slice(0, 3).map((source) => (
                                    <a
                                      key={source.url}
                                      href={source.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="risk-evidence-link"
                                    >
                                      <span className="block text-[10px] font-bold text-white">
                                        {source.publisher} · {source.source_type || "Source"}
                                      </span>
                                      {source.snippet && (
                                        <span className="mt-1 block line-clamp-2 text-[10px] leading-4 text-white">
                                          {source.snippet}
                                        </span>
                                      )}
                                    </a>
                                  ))}
                                </div>
                              ) : (
                                <p className="mt-4 text-xs leading-5 text-slate-600">
                                  No external sources were retrieved. No results does not establish whether the claim is accurate.
                                </p>
                              )}
                            </section>
                          </CardSticky>

                          <CardSticky
                            index={2}
                            incrementY={14}
                            incrementZ={10}
                          >
                            <section className="risk-report-chapter risk-stack-card">
                              <div className="risk-report-chapter__heading risk-report-chapter__heading--uncertainty">
                                <span className="risk-report-chapter__number">02</span>
                                <div>
                                  <h3>Uncertainty notes</h3>
                                  <p>What this assessment cannot establish</p>
                                </div>
                              </div>
                              <ul className="mt-4 space-y-2 text-xs font-semibold leading-5 text-slate-700">
                                {analysis.uncertainty_notes?.map((note, index) => <li key={`${note}-${index}`}>{note}</li>)}
                              </ul>
                            </section>
                          </CardSticky>
                        </ContainerScroll>
                      </div>

                      <section className="risk-report-chapter risk-report-signals">
                        <div className="risk-report-chapter__heading">
                          <span className="risk-report-chapter__number">03</span>
                          <div>
                            <h3>Signal profile</h3>
                            <p>Text patterns, not a measure of truth</p>
                          </div>
                        </div>
                        <div className="mt-5 space-y-5">
                          {SIGNALS.map(([key, title, description]) => {
                            const value = analysis.signals?.[key] ?? 0;
                            return (
                              <div key={key} title={description}>
                                <div className="mb-2 flex items-center justify-between gap-3 text-xs">
                                  <span className="font-bold text-white">{title}</span>
                                  <span className="mono font-bold text-white">{value}%</span>
                                </div>
                                <div className="signal-track h-1.5 overflow-hidden rounded-full">
                                  <div
                                    className={`signal-fill h-full rounded-full ${key === "source_attribution" || key === "context_completeness" ? "bg-sky-400" : value >= 70 ? "bg-orange-400" : "bg-amber-400"}`}
                                    style={{ width: `${value}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </section>
                  </div>
                </>
              ) : (
                <div className="flex min-h-[260px] flex-col items-center justify-center px-6 py-10 text-center">
                  <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-700 bg-slate-800/[.06] text-slate-400"><MessageSquareText size={21} aria-hidden="true" /></span>
                  <p className="text-sm font-medium text-slate-300">Your analysis will appear here</p>
                  <p className="mt-1 max-w-xs text-xs leading-5 text-slate-500">Paste a submission or choose a sample to inspect claims and context cues.</p>
                </div>
              )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            <div className="silver-glow-card overflow-hidden rounded-2xl border border-slate-700/80 bg-white/[.30] backdrop-blur-none">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-4 sm:px-6">
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800/[.06] text-amber-300"><FileSearch2 size={16} aria-hidden="true" /></span>
                  <div>
                    <h2 className="text-sm font-semibold text-slate-100">Claim reader</h2>
                    <p className="text-[11px] text-slate-500">
                      {analysis?.claims?.length || 0} claims · {record?.input_type || "text"} · {record?.language || "und"}
                    </p>
                  </div>
                </div>
                {record?.created_at && <span className="mono text-[10px] text-slate-500">{formatTime(record.created_at)}</span>}
              </div>
              <div className="p-5 sm:p-6">
                <HighlightedText
                  text={record?.text || ""}
                  claims={analysis?.claims || []}
                  selectedQuote={selectedQuote}
                  onSelect={(quote) => setSelectedQuote((current) => current === quote ? "" : quote)}
                />
                {selectedClaim && (
                  <div className="silver-glow-card mt-5 rounded-xl border border-amber-400/25 bg-white/[.30] p-4">
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-400/[.06] text-amber-300"><ShieldAlert size={15} aria-hidden="true" /></span>
                      <div className="min-w-0 flex-1">
                        <div className="mono text-[9px] uppercase tracking-[.16em] text-amber-200">Why this passage was flagged</div>
                        <p className="mt-2 text-sm leading-6 text-slate-200">{selectedClaim.explanation}</p>
                        <div className="mt-4 flex flex-wrap gap-2">
                          {Object.entries(selectedClaim.fact_check_links || {}).map(([name, url]) => (
                            <a
                              key={name}
                              href={url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/[.06] px-2.5 text-[11px] font-medium text-slate-300 transition hover:border-sky-400/40 hover:bg-slate-800/20 hover:text-sky-200"
                            >
                              {name}<ArrowUpRight size={12} aria-hidden="true" />
                            </a>
                          ))}
                        </div>
                        {selectedClaim.sources?.length > 0 && (
                          <div className="mt-4 border-t border-slate-700/70 pt-3">
                            <div className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Retrieved sources</div>
                            <div className="flex flex-wrap gap-2">
                              {selectedClaim.sources.map((source, index) => (
                                <a key={`${source.url}-${index}`} href={source.url} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/[.06] px-2 text-[10px] text-slate-300 transition hover:border-sky-400/40 hover:bg-slate-800/20 hover:text-sky-200">
                                  {source.publisher}<ArrowUpRight size={11} aria-hidden="true" />
                                </a>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                      <button type="button" aria-label="Close passage details" onClick={() => setSelectedQuote("")} className="rounded p-1 text-slate-500 hover:text-white"><X size={15} /></button>
                    </div>
                  </div>
                )}
                {analysis && !analysis.claims?.length && (
                  <div className="silver-glow-card mt-4 rounded-lg border border-slate-700/70 bg-white/[.30] px-3 py-2.5 text-xs leading-5 text-slate-400">
                    No exact passage was extracted. Read the full submission and check claims independently.
                  </div>
                )}
              </div>
            </div>

            <div className="silver-glow-card flex flex-col justify-between gap-4 rounded-2xl border border-sky-400/15 bg-white/[.30] p-4 sm:flex-row sm:items-center sm:px-5">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-400/[.06] text-sky-300"><Info size={16} aria-hidden="true" /></span>
                <div>
                  <h3 className="text-xs font-semibold text-slate-100">A pause before sharing</h3>
                  <p className="mt-1 max-w-xl text-[11px] leading-5 text-slate-400">Use this neutral checklist to review the story’s source, evidence, and context.</p>
                </div>
              </div>
              <button
                type="button"
                disabled={!analysis}
                onClick={() => setShareOpen(true)}
                className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-sky-400/25 px-3 text-xs font-semibold text-sky-200 transition hover:bg-sky-400/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Before you share <ChevronRight size={14} aria-hidden="true" />
              </button>
            </div>
          </section>
        </div>
        <footer className="mt-9 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-4 text-[10px] text-slate-600">
          <span>IsFake · AI-assisted verification cues</span>
          <span>{analysis?.source || "Analysis results require independent editorial judgment."}</span>
        </footer>
      </main>

      {historyOpen && (
        <div className="fixed inset-0 z-50">
          <button type="button" className="absolute inset-0 cursor-default bg-black/65 backdrop-blur-[2px]" aria-label="Close history drawer" onClick={() => setHistoryOpen(false)} />
          <aside role="dialog" aria-modal="true" aria-labelledby="history-title" className="silver-glow-card scrollbar-thin absolute right-0 top-0 flex h-full w-full max-w-md flex-col border-l border-slate-700 bg-white/[.30] shadow-2xl backdrop-blur-none">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-5">
              <div>
                <h2 id="history-title" className="text-base font-semibold text-white">Analysis history</h2>
                <p className="mt-1 text-xs text-slate-500">Saved in this app's local SQLite database</p>
              </div>
              <IconButton label="Close history" onClick={() => setHistoryOpen(false)}><X size={17} aria-hidden="true" /></IconButton>
            </div>
            <div className="scrollbar-thin flex-1 space-y-2 overflow-y-auto p-4">
              {historyLoading ? (
                <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-400"><LoaderCircle size={16} className="animate-spin" /> Loading saved analyses</div>
              ) : history.length ? history.map((item) => (
                <button key={item.id} type="button" onClick={() => openHistoryItem(item)} className="silver-glow-card group w-full rounded-xl border border-slate-800 bg-white/[.30] p-4 text-left transition hover:border-slate-600 hover:bg-white/[.35]">
                  <div className="flex items-center justify-between gap-3">
                    <span className={`rounded-full border px-2 py-1 text-[9px] font-semibold ${CATEGORY_STYLE[item.category] || CATEGORY_STYLE["Needs Context"]}`}>{item.category}</span>
                    <ChevronRight size={15} className="text-slate-600 transition group-hover:translate-x-0.5 group-hover:text-slate-300" aria-hidden="true" />
                  </div>
                  <p className="mt-3 line-clamp-3 text-sm leading-5 text-slate-300">{item.preview}</p>
                  <span className="mono mt-3 inline-flex items-center gap-1.5 text-[9px] text-slate-500"><Clock3 size={11} aria-hidden="true" />{formatTime(item.created_at)}</span>
                </button>
              )) : (
                <div className="flex flex-col items-center px-6 py-14 text-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-800/[.06] text-slate-400"><History size={20} aria-hidden="true" /></span>
                  <p className="mt-4 text-sm font-medium text-slate-300">No saved analyses yet</p>
                  <p className="mt-1 text-xs leading-5 text-slate-500">Your completed submissions will be available here.</p>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {shareOpen && analysis && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) setShareOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="share-title" className="silver-glow-card w-full max-w-lg rounded-2xl border border-slate-700 bg-white/[.30] p-5 shadow-2xl backdrop-blur-none sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="mono text-[10px] uppercase tracking-[.16em] text-sky-300">A moment of context</div>
                <h2 id="share-title" className="mt-2 text-xl font-semibold text-white">Before you share</h2>
              </div>
              <IconButton label="Close checklist" onClick={() => setShareOpen(false)}><X size={17} aria-hidden="true" /></IconButton>
            </div>
            <p className="mt-4 text-sm leading-6 text-slate-300">{analysis.summary}</p>
            <div className="mt-5 space-y-3">
              {[
                ["Trace the source", "Who originally published this, and can you find the original report or document?"],
                ["Check the evidence", "Do the cited facts, numbers, and quotes match a primary source?"],
                ["Look for missing context", "Are dates, location, sample size, or surrounding details included?"],
                ["Compare independent reporting", "Do reliable outlets describe the same details and limitations?"],
              ].map(([title, detail]) => (
                <div key={title} className="silver-glow-card flex gap-3 rounded-xl border border-slate-800 bg-white/[.30] p-3">
                  <span className="mt-0.5 text-sky-300"><Check size={15} aria-hidden="true" /></span>
                  <div><h3 className="text-xs font-semibold text-slate-200">{title}</h3><p className="mt-1 text-[11px] leading-5 text-slate-400">{detail}</p></div>
                </div>
              ))}
            </div>
            <p className="mt-4 text-[10px] leading-5 text-slate-500">This checklist is a prompt for careful review, not a recommendation to share or withhold the story.</p>
            <button type="button" onClick={() => setShareOpen(false)} className="mt-5 min-h-11 w-full rounded-xl bg-sky-400 px-4 text-sm font-semibold text-slate-950 transition hover:bg-sky-300">Back to the story</button>
          </section>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(firebaseConfigured);

  useEffect(() => {
    if (!firebaseConfigured || !auth) {
      setAuthLoading(false);
      return undefined;
    }
    return onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthLoading(false);
    });
  }, []);

  if (authLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-ink text-sm text-slate-300">
        <LoaderCircle size={18} className="mr-3 animate-spin text-sky-300" aria-hidden="true" />
        Checking your IsFake session…
      </main>
    );
  }

  return user ? <Dashboard user={user} /> : <Login />;
}
