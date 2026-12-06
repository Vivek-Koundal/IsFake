import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowUpRight, MessageSquareText } from "lucide-react";

export default function AnalysisBrief({
  analysis,
  loading,
  riskStyle,
  certaintyAvailable,
  certaintyValue,
  factCheckStatus,
  evidenceStatus,
  evidenceSources,
  reportProgress,
  recordId,
  onScroll,
  signals,
  sectionRef,
}) {
  const prefersReducedMotion = useReducedMotion();
  const uncertaintyNotes = Array.isArray(analysis?.uncertainty_notes)
    ? analysis.uncertainty_notes
    : [];
  const reportCards = [
    ...evidenceSources.map((sourceGroup) => ({
      type: "evidence",
      key: `evidence-${sourceGroup.key}`,
      sourceGroup,
    })),
    {
      type: "uncertainty",
      key: "uncertainty",
      notes: uncertaintyNotes,
    },
  ];
  const cardStackRef = useRef(null);
  const [activeCardIndex, setActiveCardIndex] = useState(0);

  useEffect(() => {
    setActiveCardIndex(0);
  }, [recordId]);

  function handleReportScroll(event) {
    onScroll(event);

    const scrollContainer = event.currentTarget;
    const stack = cardStackRef.current;
    if (!stack) return;

    const scrollTop = scrollContainer.scrollTop;
    const stackTop = stack.getBoundingClientRect().top
      - scrollContainer.getBoundingClientRect().top
      + scrollTop;
    const activeIndex = Array.from(stack.children).reduce((currentIndex, card, index) => {
      const cardTop = stackTop + card.offsetTop;
      return cardTop <= scrollTop + 48 ? index : currentIndex;
    }, 0);

    setActiveCardIndex((currentIndex) => currentIndex === activeIndex ? currentIndex : activeIndex);
  }

  return (
    <motion.section
      ref={sectionRef}
      id="analysis-brief"
      className="analysis-brief-section min-w-0"
      aria-label="Analysis brief"
      initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.42, ease: "easeOut" }}
    >
      <div className="analysis-brief-surface overflow-hidden rounded-2xl p-1.5">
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
          {analysis && (
            <div className="risk-brief-header__actions">
              <span className={`risk-brief-category ${riskStyle}`}>{analysis.category}</span>
              {certaintyAvailable ? (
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
              )}
            </div>
          )}
        </header>

        <div className="risk-output-card overflow-hidden rounded-xl border border-white/60 bg-slate-100">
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
                {" "}Independent sources: Google Fact Check {factCheckStatus}; trusted-site search {evidenceStatus}.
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
                  key={recordId || "current-analysis"}
                  className="risk-report-scroll"
                  role="region"
                  aria-label="Analysis report details"
                  tabIndex={0}
                  onScroll={handleReportScroll}
                >
                  <div className="mb-4">
                    <h3 className="text-sm font-bold text-neutral-800">Independent evidence</h3>
                    <p className="mt-1 text-xs text-neutral-600">
                      {evidenceSources.length
                        ? `${evidenceSources.length} trusted-source blocks · ${evidenceSources.reduce((count, group) => count + group.sources.length, 0)} source results`
                        : "No external references retrieved. No results does not establish whether the claim is accurate."}
                    </p>
                  </div>
                  <div className="risk-report-roller" aria-hidden="true" />
                  <div ref={cardStackRef} className="relative risk-report-card-stack space-y-4 py-1">
                    {reportCards.map((card, index) => {
                      const hasEvidence = card.type === "evidence";
                      const hiddenBehind = index < activeCardIndex;
                      const isPrevious = index === activeCardIndex - 1;

                      return (
                        <section
                          key={card.key}
                          aria-hidden={hiddenBehind}
                          inert={hiddenBehind ? true : undefined}
                          className={`risk-report-chapter risk-stack-card${hiddenBehind ? " is-behind" : ""}${isPrevious ? " is-previous" : ""}`}
                        >
                          <div className="risk-report-chapter__heading">
                            <span className="risk-report-chapter__number">{String(index + 1).padStart(2, "0")}</span>
                            <div>
                              <h3>{hasEvidence ? card.sourceGroup.publisher : "Uncertainty notes"}</h3>
                              <p>
                                {hasEvidence
                                  ? `${card.sourceGroup.sources.length} source result${card.sourceGroup.sources.length === 1 ? "" : "s"} · reference to review, not proof`
                                  : "What this assessment cannot establish"}
                              </p>
                            </div>
                          </div>
                          <div className={`risk-stack-card__body${isPrevious ? " is-obscured" : ""}`}>
                            {hasEvidence ? (
                              <div className="mt-4 space-y-4">
                                {card.sourceGroup.sources.map((source, sourceIndex) => (
                                  <article
                                    key={source.url}
                                    className={sourceIndex ? "border-t border-neutral-300 pt-4" : ""}
                                  >
                                    {source.source_type && (
                                      <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-600">{source.source_type}</p>
                                    )}
                                    {source.snippet && (
                                      <p className="mt-2 text-xs leading-5 text-slate-700">{source.snippet}</p>
                                    )}
                                    <a
                                      href={source.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="risk-evidence-link mt-3"
                                    >
                                      <span className="block text-[10px] font-bold text-white">
                                        Open source <ArrowUpRight size={11} className="ml-1 inline" aria-hidden="true" />
                                      </span>
                                    </a>
                                  </article>
                                ))}
                              </div>
                            ) : card.notes.length ? (
                              <div className="mt-4 space-y-2 text-xs font-semibold leading-5 text-slate-700">
                                {card.notes.map((note, noteIndex) => <p key={noteIndex}>{note}</p>)}
                              </div>
                            ) : (
                              <p className="mt-4 text-xs leading-5 text-slate-600">No uncertainty notes were reported for this assessment.</p>
                            )}
                          </div>
                        </section>
                      );
                    })}
                  </div>
                </div>

                <section className="risk-report-chapter risk-report-signals">
                  <div className="risk-report-chapter__heading">
                    <span className="risk-report-chapter__number">{String(reportCards.length + 1).padStart(2, "0")}</span>
                    <div>
                      <h3>Signal profile</h3>
                      <p>Text patterns, not a measure of truth</p>
                    </div>
                  </div>
                  <div className="mt-5 space-y-5">
                    {signals.map(([key, title, description]) => {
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
              <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-700 bg-slate-800/[.06] text-slate-400">
                <MessageSquareText size={21} aria-hidden="true" />
              </span>
              <p className="text-sm font-medium text-slate-300">Your analysis will appear here</p>
              <p className="mt-1 max-w-xs text-xs leading-5 text-slate-500">
                Paste a submission or choose a sample to inspect claims and context cues.
              </p>
            </div>
          )}
        </div>
      </div>
    </motion.section>
  );
}
