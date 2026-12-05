import { useCallback, useEffect, useRef, useState } from "react";
import { FileCode2, KeyRound, Loader2, Menu, Plus, X } from "lucide-react";
import {
  ApiError,
  createTestCase,
  getHealth,
  getRunDetail,
  getSuiteDetail,
  listSuites,
  streamEvalRun,
} from "./api/client";
import { AddTestCaseModal } from "./components/AddTestCaseModal";
import { ByokDrawer } from "./components/ByokDrawer";
import { DiffMatrix } from "./components/DiffMatrix";
import {
  HealthBanner,
  HealthStatusIndicator,
  type HealthState,
} from "./components/HealthBanner";
import { LiveResultsTable } from "./components/LiveResultsTable";
import { PromptEditor } from "./components/PromptEditor";
import { RunTrendChart } from "./components/RunTrendChart";
import type {
  EvalResultItem,
  SuiteDetail,
  SuiteSummary,
  TestCaseCreatePayload,
} from "./types";

const DEFAULT_MODEL = "gemini-3.5-flash-lite";

function EvalBenchMark() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 18 18"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="2" y="3" width="3" height="12" rx="1" fill="#ededed" />
      <rect x="7.5" y="6" width="3" height="9" rx="1" fill="#4cc38a" />
      <rect x="13" y="3" width="3" height="12" rx="1" fill="#ededed" fillOpacity="0.45" />
    </svg>
  );
}

export default function App() {
  const [healthState, setHealthState] = useState<HealthState>("checking");
  const [healthAttempt, setHealthAttempt] = useState(1);

  const [suites, setSuites] = useState<SuiteSummary[]>([]);
  const [activeSuiteId, setActiveSuiteId] = useState<string | null>(null);
  const [suiteDetail, setSuiteDetail] = useState<SuiteDetail | null>(null);
  const [loadingSuites, setLoadingSuites] = useState(true);
  const [suitesError, setSuitesError] = useState<string | null>(null);

  const [promptText, setPromptText] = useState("");
  const [runLabel, setRunLabel] = useState("Prompt v1");
  const [modelName, setModelName] = useState(DEFAULT_MODEL);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [runError, setRunError] = useState<{ message: string; isRateLimit: boolean } | null>(
    null
  );

  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [results, setResults] = useState<EvalResultItem[]>([]);
  const [isLoadingRun, setIsLoadingRun] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamTotalCases, setStreamTotalCases] = useState(0);
  const [streamLabel, setStreamLabel] = useState("");
  const abortControllerRef = useRef<AbortController | null>(null);

  const [baselineId, setBaselineId] = useState("");
  const [candidateId, setCandidateId] = useState("");

  const [isAddCaseOpen, setIsAddCaseOpen] = useState(false);
  const [isByokOpen, setIsByokOpen] = useState(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  // Strictly held in React component memory — never saved to localStorage
  const [byokApiKey, setByokApiKey] = useState("");

  const checkHealthOnce = useCallback(async () => {
    const controller = new AbortController();
    const slowTimer = window.setTimeout(() => {
      setHealthState((prev) => (prev === "ready" ? prev : "waking"));
    }, 450);

    try {
      const res = await getHealth(controller.signal);
      if (res.status === "ok") {
        setHealthState("ready");
        return true;
      }
      setHealthState("waking");
      return false;
    } catch {
      setHealthState("waking");
      return false;
    } finally {
      window.clearTimeout(slowTimer);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let pollTimer: number | undefined;

    const runCheck = async (attemptNum: number) => {
      if (!active) return;
      setHealthAttempt(attemptNum);
      const ok = await checkHealthOnce();
      if (!ok && active) {
        pollTimer = window.setTimeout(() => {
          void runCheck(attemptNum + 1);
        }, 2500);
      }
    };

    void runCheck(1);
    return () => {
      active = false;
      if (pollTimer !== undefined) window.clearTimeout(pollTimer);
    };
  }, [checkHealthOnce]);

  const loadRunResults = useCallback(async (runId: string) => {
    setSelectedRunId(runId);
    setIsLoadingRun(true);
    try {
      const detail = await getRunDetail(runId);
      setResults(detail.results);
    } catch (err) {
      setRunError({
        message: err instanceof Error ? err.message : "Failed to load run results",
        isRateLimit: false,
      });
    } finally {
      setIsLoadingRun(false);
    }
  }, []);

  const syncCompareDefaults = useCallback(
    (detail: SuiteDetail, preferredCandidateId?: string) => {
      const completed = detail.runs.filter((r) => r.status === "completed");
      if (completed.length === 0) {
        setBaselineId("");
        setCandidateId("");
        return;
      }
      const oldestRun = completed[completed.length - 1];
      const latestRun = completed[0];
      setBaselineId(oldestRun.id);
      setCandidateId(preferredCandidateId ?? latestRun.id);
    },
    []
  );

  const loadSuiteById = useCallback(
    async (
      suiteId: string,
      options?: { preservePrompt?: boolean; preferredRunId?: string }
    ) => {
      setSuitesError(null);
      try {
        const detail = await getSuiteDetail(suiteId);
        setSuiteDetail(detail);
        setActiveSuiteId(detail.id);

        if (!options?.preservePrompt) {
          setPromptText(detail.default_prompt_v1);
          setRunLabel("Prompt v1");
          setValidationError(null);
          setRunError(null);
        }

        syncCompareDefaults(detail, options?.preferredRunId);

        const targetRunId = options?.preferredRunId ?? detail.runs[0]?.id ?? null;
        if (targetRunId) {
          await loadRunResults(targetRunId);
        } else {
          setSelectedRunId(null);
          setResults([]);
        }
      } catch (err) {
        setSuitesError(err instanceof Error ? err.message : "Failed to load suite details");
      }
    },
    [loadRunResults, syncCompareDefaults]
  );

  const loadInitialSuites = useCallback(async () => {
    setLoadingSuites(true);
    setSuitesError(null);
    try {
      const list = await listSuites();
      setSuites(list);
      if (list.length > 0) {
        const defaultSuite =
          list.find((s) => s.name.toLowerCase().includes("refund")) ?? list[0];
        await loadSuiteById(defaultSuite.id);
      }
    } catch (err) {
      setSuitesError(err instanceof Error ? err.message : "Failed to load suites");
    } finally {
      setLoadingSuites(false);
    }
  }, [loadSuiteById]);

  useEffect(() => {
    if (healthState === "ready") {
      void loadInitialSuites();
    }
  }, [healthState, loadInitialSuites]);

  const handleSelectSuite = (suiteId: string) => {
    if (isStreaming || suiteId === activeSuiteId) return;
    setIsMobileNavOpen(false);
    void loadSuiteById(suiteId);
  };

  const handleLoadV1 = () => {
    if (!suiteDetail) return;
    setPromptText(suiteDetail.default_prompt_v1);
    setRunLabel("Prompt v1");
    setValidationError(null);
  };

  const handleLoadV2 = () => {
    if (!suiteDetail) return;
    setPromptText(suiteDetail.improved_prompt_v2);
    setRunLabel("Improved Prompt v2");
    setValidationError(null);
  };

  const handleRunEvaluation = async () => {
    if (!suiteDetail) return;

    const trimmedPrompt = promptText.trim();
    if (!trimmedPrompt) {
      setValidationError("System prompt cannot be empty");
      return;
    }

    setValidationError(null);
    setRunError(null);

    const effectiveLabel = runLabel.trim() || "Custom Eval Run";
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsStreaming(true);
    setStreamLabel(effectiveLabel);
    setStreamTotalCases(suiteDetail.test_cases.length);
    setResults([]);

    let completedRunId: string | null = null;

    try {
      await streamEvalRun(
        {
          suite_id: suiteDetail.id,
          prompt_text: trimmedPrompt,
          label: effectiveLabel,
          model_name: modelName,
        },
        {
          onRunStarted: (ev) => {
            setSelectedRunId(ev.run_id);
            setStreamTotalCases(ev.total_cases);
          },
          onCaseResult: (item) => {
            setResults((prev) => [...prev, item]);
          },
          onRunCompleted: (ev) => {
            completedRunId = ev.run_id;
          },
        },
        {
          byokApiKey,
          signal: controller.signal,
        }
      );

      setIsStreaming(false);
      const updatedSuites = await listSuites();
      setSuites(updatedSuites);
      await loadSuiteById(suiteDetail.id, {
        preservePrompt: true,
        preferredRunId: completedRunId ?? undefined,
      });
    } catch (err) {
      setIsStreaming(false);
      if (err instanceof DOMException && err.name === "AbortError") {
        setRunError({ message: "Evaluation run cancelled", isRateLimit: false });
        return;
      }
      if (err instanceof ApiError) {
        setRunError({
          message: err.message,
          isRateLimit: err.status === 429,
        });
        return;
      }
      setRunError({
        message: err instanceof Error ? err.message : "Evaluation stream failed",
        isRateLimit: false,
      });
    } finally {
      abortControllerRef.current = null;
    }
  };

  const handleCancelRun = () => {
    abortControllerRef.current?.abort();
  };

  const handleAddTestCase = async (payload: TestCaseCreatePayload) => {
    if (!suiteDetail) return;
    await createTestCase(suiteDetail.id, payload);
    const updatedSuites = await listSuites();
    setSuites(updatedSuites);
    await loadSuiteById(suiteDetail.id, {
      preservePrompt: true,
      preferredRunId: selectedRunId ?? undefined,
    });
  };

  const hasByokKey = byokApiKey.trim().length > 0;

  const activePreset: "v1" | "v2" | "custom" = !suiteDetail
    ? "custom"
    : promptText.trim() === suiteDetail.default_prompt_v1.trim()
      ? "v1"
      : promptText.trim() === suiteDetail.improved_prompt_v2.trim()
        ? "v2"
        : "custom";

  const completedRuns = (suiteDetail?.runs ?? []).filter((r) => r.status === "completed");
  const selectedRun = suiteDetail?.runs.find((r) => r.id === selectedRunId) ?? null;
  const baselineRun = completedRuns[completedRuns.length - 1] ?? null;

  const livePassedCount = results.filter((r) => r.passed).length;
  const displayTotalCases = isStreaming
    ? streamTotalCases
    : selectedRun?.total_cases ?? suiteDetail?.test_cases.length ?? 0;
  const displayPassedCases = isStreaming
    ? livePassedCount
    : selectedRun?.passed_cases ?? 0;
  const displayPassRate = isStreaming
    ? results.length > 0
      ? (livePassedCount / results.length) * 100
      : 0
    : selectedRun?.pass_rate ?? 0;
  const displayAvgLatency = isStreaming
    ? results.length > 0
      ? Math.round(results.reduce((acc, r) => acc + r.latency_ms, 0) / results.length)
      : 0
    : selectedRun?.avg_latency_ms ?? 0;

  const passDeltaVsBaseline =
    !isStreaming &&
    selectedRun &&
    baselineRun &&
    selectedRun.id !== baselineRun.id
      ? Number((selectedRun.pass_rate - baselineRun.pass_rate).toFixed(1))
      : null;

  const latencyDeltaVsBaseline =
    !isStreaming &&
    selectedRun &&
    baselineRun &&
    selectedRun.id !== baselineRun.id
      ? selectedRun.avg_latency_ms - baselineRun.avg_latency_ms
      : null;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0f0f10]">
      <div className="flex h-14 items-center justify-between border-b bench-hairline px-5">
        <div className="flex items-center gap-2">
          <EvalBenchMark />
          <span className="text-base font-medium leading-none text-[#ededed]">EvalBench</span>
        </div>
        <button
          type="button"
          onClick={() => setIsMobileNavOpen(false)}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#85858b] hover:bg-[#232325] hover:text-[#ededed] lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" strokeWidth={1.5} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4">
        <div>
          <p className="mb-2 px-2 text-xs text-[#85858b]">Suites</p>
          <nav aria-label="Evaluation suites" className="space-y-1">
            {suites.map((suite) => {
              const isActive = suite.id === activeSuiteId;
              return (
                <button
                  key={suite.id}
                  type="button"
                  disabled={isStreaming}
                  onClick={() => handleSelectSuite(suite.id)}
                  className={`flex h-9 w-full items-center gap-2 rounded-lg px-2 text-left text-sm transition-colors duration-150 ease-bench disabled:cursor-not-allowed disabled:opacity-50 ${
                    isActive
                      ? "bench-active-row text-[#ededed]"
                      : "text-[#a1a1a6] hover:bg-[#19191b] hover:text-[#ededed]"
                  }`}
                >
                  <FileCode2
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? "text-[#ededed]" : "text-[#85858b]"
                    }`}
                    strokeWidth={1.5}
                  />
                  <span className="min-w-0 flex-1 truncate">{suite.name}</span>
                  <span className="shrink-0 font-mono text-xs tabular-nums text-[#85858b]">
                    {suite.test_case_count}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="mt-6">
          <p className="mb-2 px-2 text-xs text-[#85858b]">Recent runs</p>
          <div className="space-y-1">
            {completedRuns.length === 0 ? (
              <p className="px-2 py-2 text-xs text-[#85858b]">No runs recorded</p>
            ) : (
              completedRuns.slice(0, 8).map((run) => {
                const isSelected = run.id === selectedRunId && !isStreaming;
                const dotColor =
                  run.pass_rate >= 80
                    ? "bg-[#4cc38a]"
                    : run.pass_rate >= 50
                      ? "bg-[#e5a93c]"
                      : "bg-[#e5484d]";
                return (
                  <button
                    key={run.id}
                    type="button"
                    disabled={isStreaming}
                    onClick={() => {
                      setIsMobileNavOpen(false);
                      void loadRunResults(run.id);
                    }}
                    className={`flex h-9 w-full items-center gap-2 rounded-lg px-2 text-left text-xs transition-colors duration-150 ease-bench disabled:cursor-not-allowed disabled:opacity-50 ${
                      isSelected
                        ? "bg-[#232325] text-[#ededed]"
                        : "text-[#a1a1a6] hover:bg-[#19191b] hover:text-[#ededed]"
                    }`}
                  >
                    <span className="flex w-4 shrink-0 items-center justify-center">
                      <span className={`h-2 w-2 rounded-full ${dotColor}`} />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{run.label}</span>
                    <span className="shrink-0 font-mono tabular-nums text-[#85858b]">
                      {run.pass_rate.toFixed(1)}%
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      <div className="space-y-2 border-t bench-hairline p-4">
        <div className="flex h-8 items-center justify-between px-2">
          <HealthStatusIndicator state={healthState} />
        </div>
        <button
          type="button"
          onClick={() => {
            setIsMobileNavOpen(false);
            setIsByokOpen(true);
          }}
          className="flex h-9 w-full items-center justify-between gap-2 rounded-lg border bench-hairline bg-[#19191b] px-3 text-xs text-[#ededed] transition-colors duration-150 ease-bench hover:bg-[#232325]"
        >
          <span className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#85858b]" strokeWidth={1.5} />
            <span>API key</span>
          </span>
          <span
            className={`font-mono text-xs ${
              hasByokKey ? "text-[#4cc38a]" : "text-[#85858b]"
            }`}
          >
            {hasByokKey ? "BYOK" : "Hosted"}
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#141415] text-[#ededed]">
      {/* Desktop persistent left rail */}
      <aside className="hidden w-[264px] shrink-0 border-r bench-hairline lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over rail */}
      {isMobileNavOpen && (
        <div className="fixed inset-0 z-40 flex bg-black/60 backdrop-blur-[2px] lg:hidden">
          <aside className="w-[264px] max-w-[82vw] border-r bench-hairline">
            {sidebarContent}
          </aside>
          <button
            type="button"
            className="flex-1"
            onClick={() => setIsMobileNavOpen(false)}
            aria-label="Close navigation backdrop"
          />
        </div>
      )}

      {/* Main bench */}
      <div className="flex min-w-0 flex-1 flex-col">
        <HealthBanner
          state={healthState}
          attempt={healthAttempt}
          onRetry={() => void checkHealthOnce()}
        />

        {/* Mobile header bar */}
        <header className="flex h-14 items-center justify-between border-b bench-hairline bg-[#0f0f10] px-4 lg:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsMobileNavOpen(true)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#a1a1a6] hover:bg-[#232325] hover:text-[#ededed]"
              aria-label="Open suites sidebar"
            >
              <Menu className="h-4 w-4" strokeWidth={1.5} />
            </button>
            <div className="flex items-center gap-2">
              <EvalBenchMark />
              <span className="text-base font-medium text-[#ededed]">EvalBench</span>
            </div>
          </div>
          <HealthStatusIndicator state={healthState} />
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {suitesError && (
            <div
              role="alert"
              className="rounded-xl border border-[#e5484d]/30 bg-[#e5484d]/10 px-4 py-3 text-xs text-[#ededed]"
            >
              {suitesError}
            </div>
          )}

          {loadingSuites || !suiteDetail ? (
            <div className="rounded-2xl border bench-hairline bg-[#19191b] px-6 py-20 text-center text-xs text-[#85858b]">
              <Loader2
                className="mx-auto mb-3 h-4 w-4 animate-spin text-[#85858b]"
                strokeWidth={1.5}
              />
              {healthState === "ready"
                ? "Loading evaluation suites and baseline run…"
                : "Waiting for backend engine to respond…"}
            </div>
          ) : (
            <div className="animate-bench-enter space-y-6">
              {/* Context Header */}
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="space-y-1">
                  <h1 className="text-[28px] font-medium leading-[1.15] text-[#ededed]">
                    {suiteDetail.name}
                  </h1>
                  <p className="max-w-2xl text-sm leading-5 text-[#a1a1a6]">
                    {suiteDetail.description}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isStreaming}
                  onClick={() => setIsAddCaseOpen(true)}
                  className="inline-flex h-9 items-center gap-2 rounded-lg border bench-hairline-strong bg-[#232325] px-4 text-xs font-medium text-[#ededed] transition-colors duration-150 ease-bench hover:bg-[#2c2c2f] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Plus className="h-4 w-4 text-[#a1a1a6]" strokeWidth={1.5} />
                  Add test case
                </button>
              </div>

              {/* Asymmetric Top Bench: Prompt Workbench (2/3) + Active Run Stats (1/3) */}
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                <div className="xl:col-span-8">
                  <PromptEditor
                    promptText={promptText}
                    onPromptChange={(val) => {
                      setPromptText(val);
                      if (validationError && val.trim()) setValidationError(null);
                    }}
                    runLabel={runLabel}
                    onRunLabelChange={setRunLabel}
                    modelName={modelName}
                    onModelChange={setModelName}
                    onLoadV1={handleLoadV1}
                    onLoadV2={handleLoadV2}
                    onRunEvaluation={() => void handleRunEvaluation()}
                    onCancelRun={handleCancelRun}
                    isStreaming={isStreaming}
                    isEngineReady={healthState === "ready"}
                    validationError={validationError}
                    runError={runError}
                    onOpenByok={() => setIsByokOpen(true)}
                    hasByokKey={hasByokKey}
                    activePreset={activePreset}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 xl:col-span-4 xl:grid-cols-1">
                  <div className="flex flex-col justify-between rounded-2xl border bench-hairline bg-[#19191b] p-5">
                    <p className="text-xs text-[#85858b]">Pass rate</p>
                    <p className="mt-3 font-mono text-[32px] font-medium leading-none tabular-nums text-[#ededed]">
                      {displayPassRate.toFixed(1)}%
                    </p>
                    <p className="mt-3 font-mono text-xs tabular-nums text-[#85858b]">
                      {passDeltaVsBaseline !== null && baselineRun ? (
                        <span
                          className={
                            passDeltaVsBaseline > 0
                              ? "text-[#4cc38a]"
                              : passDeltaVsBaseline < 0
                                ? "text-[#e5484d]"
                                : "text-[#85858b]"
                          }
                        >
                          {passDeltaVsBaseline > 0 ? "+" : ""}
                          {passDeltaVsBaseline.toFixed(1)}% vs {baselineRun.label}
                        </span>
                      ) : isStreaming ? (
                        `Streaming ${results.length}/${displayTotalCases}`
                      ) : (
                        selectedRun?.label ?? "Baseline"
                      )}
                    </p>
                  </div>

                  <div className="flex flex-col justify-between rounded-2xl border bench-hairline bg-[#19191b] p-5">
                    <p className="text-xs text-[#85858b]">Passed cases</p>
                    <p className="mt-3 font-mono text-[32px] font-medium leading-none tabular-nums text-[#ededed]">
                      {displayPassedCases} / {displayTotalCases}
                    </p>
                    <p className="mt-3 text-xs text-[#85858b]">
                      Deterministic checks &amp; judge score ≥ 4
                    </p>
                  </div>

                  <div className="flex flex-col justify-between rounded-2xl border bench-hairline bg-[#19191b] p-5">
                    <p className="text-xs text-[#85858b]">Average latency</p>
                    <p className="mt-3 font-mono text-[32px] font-medium leading-none tabular-nums text-[#ededed]">
                      {displayAvgLatency.toLocaleString()} ms
                    </p>
                    <p className="mt-3 font-mono text-xs tabular-nums text-[#85858b]">
                      {latencyDeltaVsBaseline !== null && baselineRun ? (
                        <>
                          {latencyDeltaVsBaseline > 0 ? "+" : ""}
                          {latencyDeltaVsBaseline.toLocaleString()} ms vs {baselineRun.label}
                        </>
                      ) : (
                        selectedRun?.model_name ?? modelName
                      )}
                    </p>
                  </div>
                </div>
              </div>

              {/* Live Streaming Results Table */}
              <LiveResultsTable
                testCases={suiteDetail.test_cases}
                runs={suiteDetail.runs}
                selectedRunId={selectedRunId}
                onSelectRun={(id) => void loadRunResults(id)}
                results={results}
                isLoadingRun={isLoadingRun}
                isStreaming={isStreaming}
                streamTotalCases={streamTotalCases}
                streamLabel={streamLabel}
              />

              {/* Asymmetric Analytics Row: Wide Trend Chart (2/3) + Compact Run Ledger (1/3) */}
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                <div className="xl:col-span-8">
                  <RunTrendChart runs={suiteDetail.runs} />
                </div>

                <section className="flex flex-col rounded-2xl border bench-hairline bg-[#19191b] p-5 xl:col-span-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-medium text-[#ededed]">Run ledger</h2>
                    <span className="font-mono text-xs tabular-nums text-[#85858b]">
                      {completedRuns.length} {completedRuns.length === 1 ? "run" : "runs"}
                    </span>
                  </div>

                  <div className="mt-4 flex-1 space-y-3 overflow-y-auto">
                    {completedRuns.length === 0 ? (
                      <p className="py-8 text-center text-xs text-[#85858b]">
                        No completed runs yet
                      </p>
                    ) : (
                      completedRuns.slice(0, 6).map((run) => {
                        const isSelected = run.id === selectedRunId && !isStreaming;
                        const pct = Math.max(0, Math.min(100, run.pass_rate));
                        return (
                          <button
                            key={run.id}
                            type="button"
                            disabled={isStreaming}
                            onClick={() => void loadRunResults(run.id)}
                            className={`w-full rounded-xl border p-3 text-left transition-colors duration-150 ease-bench disabled:cursor-not-allowed disabled:opacity-50 ${
                              isSelected
                                ? "bench-hairline-strong bg-[#232325]"
                                : "bench-hairline bg-[#141415] hover:bg-[#232325]/60"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-xs font-medium text-[#ededed]">
                                {run.label}
                              </span>
                              <span className="shrink-0 font-mono text-xs tabular-nums text-[#ededed]">
                                {run.pass_rate.toFixed(1)}%
                              </span>
                            </div>
                            <div className="mt-2 h-1 w-full overflow-hidden rounded-sm bg-[#232325]">
                              <div
                                className="h-full w-full origin-left bg-[#4cc38a]"
                                style={{ transform: `scaleX(${pct / 100})` }}
                              />
                            </div>
                            <div className="mt-2 flex items-center justify-between font-mono text-xs tabular-nums text-[#85858b]">
                              <span>
                                {run.passed_cases}/{run.total_cases} passed
                              </span>
                              <span>{run.avg_latency_ms.toLocaleString()} ms</span>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </section>
              </div>

              {/* Regression Diff Matrix */}
              <DiffMatrix
                runs={suiteDetail.runs}
                baselineId={baselineId}
                candidateId={candidateId}
                onBaselineChange={setBaselineId}
                onCandidateChange={setCandidateId}
              />
            </div>
          )}
        </main>
      </div>

      <AddTestCaseModal
        isOpen={isAddCaseOpen}
        suiteName={suiteDetail?.name ?? ""}
        onClose={() => setIsAddCaseOpen(false)}
        onSubmit={handleAddTestCase}
      />

      <ByokDrawer
        isOpen={isByokOpen}
        apiKey={byokApiKey}
        onSaveKey={setByokApiKey}
        onClose={() => setIsByokOpen(false)}
      />
    </div>
  );
}
