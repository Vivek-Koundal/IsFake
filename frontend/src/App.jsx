import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  ChevronRight,
  Clock3,
  FileSearch2,
  History,
  Image,
  Info,
  Link2,
  LoaderCircle,
  LogOut,
  Mic,
  MicOff,
  Newspaper,
  Search,
  ShieldAlert,
  Sparkles,
  Type,
  X,
} from "lucide-react";
import Login from "./Login.jsx";
import LoadingState from "./components/ui/loading-state.jsx";
import AnalysisBrief from "./components/AnalysisBrief.jsx";
import IsFakeFooter from "./components/ui/isfake-footer.tsx";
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
    const durations = LOADING_PIPELINE_STAGES.map(({ stage }) =>
      stage === "Claim Extractor"
        ? 15_000 + Math.random() * 4_000
        : 700 + Math.random() * 2_100,
    );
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
  const estimatedTimelineMs = stageDurations.reduce((total, duration) => total + duration, 0);
  const estimatedTimelineFinished = stageDurations.length > 0 && elapsedMs >= estimatedTimelineMs;

  const hasResults = Array.isArray(record?.pipeline) && record.pipeline.length > 0;
  const stages = loading
    ? LOADING_PIPELINE_STAGES
    : hasResults
      ? record.pipeline
      : LOADING_PIPELINE_STAGES;
  const totalTokens = (record?.metrics?.input_tokens || 0) + (record?.metrics?.output_tokens || 0);

  return (
    <section id="analysis-pipeline" className="analysis-pipeline silver-glow-card" aria-label="Analysis pipeline">
      <header className="analysis-pipeline__header">
        <div className="analysis-pipeline__heading">
          <span className="analysis-pipeline__icon"><FileSearch2 size={16} aria-hidden="true" /></span>
          <div>
            <h2>Analysis pipeline</h2>
            <p>
              {loading
                ? "Stage timings finalize when the report returns."
                : hasResults
                  ? `${stages.length} processing stages`
                  : "The stages used to build each report"}
            </p>
          </div>
        </div>
        {loading ? (
          <LoadingState
            key={activeStageIndex}
            label={estimatedTimelineFinished
              ? "Waiting for analysis service"
              : LOADING_PIPELINE_STAGES[activeStageIndex]?.stage || "Processing"}
            variant={["Drive", "Dots", "Orbit"][activeStageIndex % 3]}
          />
        ) : hasResults ? (
          <div className="analysis-pipeline__metrics">
            <Clock3 size={13} aria-hidden="true" />
            <span>
              {Number.isFinite(record?.metrics?.latency_ms) ? `${record.metrics.latency_ms} ms` : "Timing unavailable"}
              {totalTokens > 0 ? ` · ${totalTokens} tokens` : ""}
              {record?.metrics?.estimated_cost_usd != null ? ` · $${record.metrics.estimated_cost_usd}` : ""}
            </span>
          </div>
        ) : (
          <span className="analysis-pipeline__ready">Ready</span>
        )}
      </header>
      {loading && (
        <p className="analysis-pipeline__note">
          The active stage is an estimated visual timeline; completed rows below use server timings.
        </p>
      )}
      <ol className="analysis-pipeline__steps">
        {stages.map((step, index) => {
          const isCurrent = loading && !estimatedTimelineFinished && index === activeStageIndex;
          const isEstimatedComplete = loading && (estimatedTimelineFinished || index < activeStageIndex);
          const actualComplete = !loading && hasResults;
          const status = loading
            ? estimatedTimelineFinished
              ? "Estimate complete"
              : isCurrent ? "Working" : isEstimatedComplete ? "Passed · estimate" : "Queued"
            : hasResults
              ? `${step.status} · ${Number.isFinite(step.duration_ms) ? `${step.duration_ms} ms` : "timing unavailable"}`
              : "Ready";

          return (
            <li
              key={`${step.stage}-${index}`}
              title={step.detail}
              className={`analysis-pipeline__step${isCurrent ? " is-current" : ""}${actualComplete || isEstimatedComplete ? " is-complete" : ""}`}
            >
              <span className="analysis-pipeline__number">{index + 1}</span>
              <div className="analysis-pipeline__step-copy">
                <div className="analysis-pipeline__step-heading">
                  <span>{step.stage}</span>
                  <span className="analysis-pipeline__status">{status}</span>
                </div>
                <p className="sr-only">{step.detail || "No stage details provided."}</p>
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
  const [inputMode, setInputMode] = useState("text");
  const [article, setArticle] = useState("");
  const [articleUrl, setArticleUrl] = useState("");
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceInterim, setVoiceInterim] = useState("");
  const speechRecognitionRef = useRef(null);
  const [imagePreview, setImagePreview] = useState("");
  const [ocrLoading, setOcrLoading] = useState(false);
  const [record, setRecord] = useState(null);
  const [selectedQuote, setSelectedQuote] = useState("");
  const [loading, setLoading] = useState(false);
  const [reportProgress, setReportProgress] = useState(0);
  const [error, setError] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [health, setHealth] = useState(null);

  const sampleCases = useMemo(() => EMPTY_SAMPLE, []);
  const analysis = record?.analysis;
  const analysisBriefRef = useRef(null);
  const analysisRecordBeforeLoadRef = useRef(record);
  const wasLoadingRef = useRef(false);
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
    let animationFrame = 0;
    let removeScrollInterrupts = () => {};

    if (loading) {
      if (!wasLoadingRef.current) analysisRecordBeforeLoadRef.current = record;
    } else if (wasLoadingRef.current && record && record !== analysisRecordBeforeLoadRef.current) {
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const brief = analysisBriefRef.current;
      if (brief && reduceMotion) {
        brief.scrollIntoView({ behavior: "instant", block: "start" });
      } else if (brief) {
        const startY = window.scrollY;
        const scrollMargin = Number.parseFloat(window.getComputedStyle(brief).scrollMarginTop) || 0;
        const maxScrollY = document.documentElement.scrollHeight - window.innerHeight;
        const targetY = Math.max(
          0,
          Math.min(maxScrollY, startY + brief.getBoundingClientRect().top - scrollMargin),
        );
        const distance = targetY - startY;
        const duration = 1600;
        let startTime;

        const cancelAutoScroll = () => {
          if (animationFrame) {
            cancelAnimationFrame(animationFrame);
            animationFrame = 0;
          }
          removeScrollInterrupts();
        };
        const onUserInteraction = () => cancelAutoScroll();
        window.addEventListener("wheel", onUserInteraction, { passive: true });
        window.addEventListener("touchstart", onUserInteraction, { passive: true });
        window.addEventListener("keydown", onUserInteraction);
        removeScrollInterrupts = () => {
          window.removeEventListener("wheel", onUserInteraction);
          window.removeEventListener("touchstart", onUserInteraction);
          window.removeEventListener("keydown", onUserInteraction);
        };

        const animateScroll = (timestamp) => {
          if (startTime === undefined) startTime = timestamp;
          const progress = Math.min((timestamp - startTime) / duration, 1);
          const easedProgress = progress < 0.5
            ? 4 * progress ** 3
            : 1 - ((-2 * progress + 2) ** 3) / 2;
          window.scrollTo({ top: startY + distance * easedProgress, behavior: "instant" });
          if (progress < 1) {
            animationFrame = requestAnimationFrame(animateScroll);
          } else {
            animationFrame = 0;
            removeScrollInterrupts();
          }
        };

        animationFrame = requestAnimationFrame(animateScroll);
      }
    }
    wasLoadingRef.current = loading;

    return () => {
      if (animationFrame) cancelAnimationFrame(animationFrame);
      removeScrollInterrupts();
    };
  }, [loading, record]);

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

  useEffect(() => () => {
    speechRecognitionRef.current?.abort();
  }, []);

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

  function toggleVoiceInput() {
    if (voiceListening) {
      speechRecognitionRef.current?.stop();
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError("Voice dictation is not supported in this browser. Try Chrome or Edge.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = navigator.language || "en-US";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      let finalTranscript = "";
      let interimTranscript = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result.isFinal) finalTranscript += result[0].transcript;
      }
      for (let index = 0; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (!result.isFinal) interimTranscript += result[0].transcript;
      }
      if (finalTranscript) {
        setArticle((current) => {
          const separator = current && !/\s$/.test(current) ? " " : "";
          return `${current}${separator}${finalTranscript}`.slice(0, 20_000);
        });
      }
      setVoiceInterim(interimTranscript.trim());
    };
    recognition.onerror = (event) => {
      const messages = {
        "audio-capture": "No microphone was found. Connect a microphone and try again.",
        "not-allowed": "Microphone access was denied. Allow microphone access in your browser and try again.",
        "service-not-allowed": "The browser blocked speech recognition.",
        "no-speech": "No speech was detected. Try speaking closer to the microphone.",
        network: "Speech recognition is unavailable due to a network error.",
      };
      setError(messages[event.error] || "Voice dictation stopped unexpectedly.");
    };
    recognition.onend = () => {
      if (speechRecognitionRef.current === recognition) {
        speechRecognitionRef.current = null;
        setVoiceListening(false);
        setVoiceInterim("");
      }
    };

    try {
      speechRecognitionRef.current = recognition;
      recognition.start();
      setVoiceListening(true);
      setVoiceInterim("");
      setError("");
    } catch (startError) {
      speechRecognitionRef.current = null;
      setVoiceListening(false);
      setError(`Could not start voice dictation: ${startError.message}`);
    }
  }

  async function runAnalysis(text = article, sourceType = inputMode) {
    const trimmed = text.trim();
    if (sourceType === "url" ? !articleUrl.trim() : !trimmed) {
      setError(sourceType === "url" ? "Paste an article URL to begin your analysis." : "Add text or upload an image to begin your analysis.");
      return;
    }
    if (sourceType !== "url") setArticle(trimmed);
    setRecord(null);
    setReportProgress(0);
    setLoading(true);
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
    ? Array.from(
      Array.from(new Map(
        analysis.claims
          .flatMap((claim) => Array.isArray(claim.sources) ? claim.sources : [])
          .filter((source) => source && typeof source.url === "string" && source.url)
          .map((source) => [source.url, source]),
      ).values()).reduce((groups, source) => {
        const publisher = typeof source.publisher === "string" && source.publisher.trim()
          ? source.publisher.trim()
          : "Independent source";
        const key = publisher.toLowerCase();
        const group = groups.get(key) || { key, publisher, sources: [] };
        group.sources.push(source);
        groups.set(key, group);
        return groups;
      }, new Map()).values(),
    )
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
        <div className="dashboard-background-scrim absolute inset-0" />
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

      <main className="dashboard-main relative z-10 mx-auto max-w-[1600px] px-4 pb-14 pt-7 sm:px-7 lg:px-10 lg:pt-10">
        <section aria-labelledby="sample-heading" className="dashboard-samples mb-7">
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
                className="dashboard-sample-card silver-glow-card group flex min-h-[62px] items-center gap-3 rounded-xl border border-slate-700/75 bg-white/[.30] px-3.5 text-left backdrop-blur-none transition duration-200 hover:border-amber-300/35 hover:bg-white/[.35] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 disabled:cursor-wait disabled:opacity-60"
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

        <div className="dashboard-content-grid grid items-stretch gap-5 lg:grid-cols-[minmax(350px,.84fr)_minmax(0,1.16fr)] lg:gap-6">
          <div className="min-w-0 space-y-5">
          <section id="source-material" className="dashboard-source-material silver-glow-card overflow-hidden rounded-2xl border border-slate-700/80 bg-white/[.30] shadow-none backdrop-blur-none">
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
            <div className="dashboard-source-material__body p-4 sm:p-5">
              <div role="group" aria-label="Choose submission type" className="dashboard-source-material__tabs mb-4 grid grid-cols-3 gap-1 rounded-xl border border-slate-700/80 bg-neutral-950/[.06] p-1 backdrop-blur-none">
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
                    className="dashboard-source-material__textarea scrollbar-thin w-full resize-y rounded-xl border border-slate-700/80 bg-neutral-950/[.06] p-4 text-[14px] leading-7 text-slate-100 placeholder:text-slate-300 backdrop-blur-none focus:border-sky-400/60 focus:outline-none focus:ring-2 focus:ring-sky-400/10"
                  />
                  <div className="mt-2 flex min-h-10 items-center justify-between gap-3">
                    <p className="text-[11px] leading-5 text-slate-500" aria-live="polite">
                      {voiceListening
                        ? voiceInterim ? `Listening… ${voiceInterim}` : "Listening… speak now."
                        : "Dictate into this field using your microphone."}
                    </p>
                    <button
                      type="button"
                      onClick={toggleVoiceInput}
                      disabled={loading || ocrLoading}
                      aria-label={voiceListening ? "Stop voice dictation" : "Start voice dictation"}
                      aria-pressed={voiceListening}
                      className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 disabled:cursor-not-allowed disabled:opacity-50 ${voiceListening ? "border-red-400/40 bg-red-400/10 text-red-200 hover:bg-red-400/15" : "border-slate-700 bg-slate-900/20 text-slate-300 hover:border-slate-500 hover:text-white"}`}
                    >
                      {voiceListening ? <MicOff size={15} aria-hidden="true" /> : <Mic size={15} aria-hidden="true" />}
                      {voiceListening ? "Stop dictation" : "Dictate"}
                    </button>
                  </div>
                </>
              )}
              <div className="dashboard-source-material__notice mt-3 flex items-start gap-2 text-[11px] leading-5 text-slate-500">
                <Info size={14} className="mt-0.5 shrink-0 text-slate-400" aria-hidden="true" />
                <p>Risk and context signals only — not a definitive verdict or a replacement for newsroom review.</p>
              </div>
              <button
                type="button"
                disabled={loading || ocrLoading || !canAnalyze}
                onClick={() => runAnalysis(article, inputMode)}
                aria-busy={loading}
                className={`dashboard-source-material__analyze analysis-submit-button silver-glow-card mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-300/40 bg-panel/[.3] px-5 text-sm font-bold text-white shadow-[0_6px_25px_rgba(226,232,240,.12)] transition hover:border-slate-200/70 hover:bg-panel/[.42] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 disabled:cursor-not-allowed disabled:opacity-100 ${loading ? "is-loading" : ""}`}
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
          </div>

          <section className="analysis-side-stack min-w-0" aria-live="polite">
            <AnalysisPipelinePanel loading={loading} record={record} />

            <div id="claim-reader" className="analysis-claim-reader silver-glow-card overflow-hidden rounded-2xl border border-slate-700/80 bg-white/[.30] backdrop-blur-none">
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
              <div className="analysis-claim-reader__content p-5 sm:p-6">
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
        <AnalysisBrief
          sectionRef={analysisBriefRef}
          analysis={analysis}
          loading={loading}
          riskStyle={riskStyle}
          certaintyAvailable={certaintyAvailable}
          certaintyValue={certaintyValue}
          factCheckStatus={lookupStatus(factCheckStage)}
          evidenceStatus={lookupStatus(evidenceStage)}
          evidenceSources={evidenceSources}
          reportProgress={reportProgress}
          recordId={record?.id}
          onScroll={updateReportProgress}
          signals={SIGNALS}
        />
        <IsFakeFooter
          height="clamp(280px, 42vw, 360px)"
          headline="Look past the headline."
          subline="Review the claim, evidence, and context before sharing."
          contactLines={["Independent source review", "AI-assisted signals, human judgment"]}
          copyright={["(c) 2026 IsFake", "Not a definitive fact-check"]}
          className="mt-10 rounded-2xl border border-slate-700/80"
          style={{
            "--color-background": "#111827",
            "--color-foreground": "#f5f5f5",
            "--color-muted-foreground": "#94a3b8",
            "--color-primary": "#f59e0b",
          }}
        />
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
