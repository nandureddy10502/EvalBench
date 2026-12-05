import { useCallback, useEffect, useRef, useState } from "react";
import { KeyRound, Layers, Loader2, Terminal } from "lucide-react";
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
import { HealthBanner, HealthStatusPill, type HealthState } from "./components/HealthBanner";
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

export default function App() {
  // Health / cold-start state
  const [healthState, setHealthState] = useState<HealthState>("checking");
  const [healthAttempt, setHealthAttempt] = useState(1);

  // Suite & run state
  const [suites, setSuites] = useState<SuiteSummary[]>([]);
  const [activeSuiteId, setActiveSuiteId] = useState<string | null>(null);
  const [suiteDetail, setSuiteDetail] = useState<SuiteDetail | null>(null);
  const [loadingSuites, setLoadingSuites] = useState(true);
  const [suitesError, setSuitesError] = useState<string | null>(null);

  // Prompt workbench state
  const [promptText, setPromptText] = useState("");
  const [runLabel, setRunLabel] = useState("Improved Prompt v2");
  const [modelName, setModelName] = useState(DEFAULT_MODEL);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [runError, setRunError] = useState<{ message: string; isRateLimit: boolean } | null>(
    null
  );

  // Results table & streaming state
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [results, setResults] = useState<EvalResultItem[]>([]);
  const [isLoadingRun, setIsLoadingRun] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamTotalCases, setStreamTotalCases] = useState(0);
  const [streamLabel, setStreamLabel] = useState("");
  const abortControllerRef = useRef<AbortController | null>(null);

  // Regression diff state
  const [baselineId, setBaselineId] = useState("");
  const [candidateId, setCandidateId] = useState("");

  // Modals & BYOK (strictly React memory only — never localStorage)
  const [isAddCaseOpen, setIsAddCaseOpen] = useState(false);
  const [isByokOpen, setIsByokOpen] = useState(false);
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
        message: err instanceof Error ? err.message : "Failed to load run results.",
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
        setSuitesError(err instanceof Error ? err.message : "Failed to load suite details.");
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
      setSuitesError(err instanceof Error ? err.message : "Failed to load suites.");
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
      setValidationError("System prompt cannot be empty.");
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
        setRunError({ message: "Evaluation run cancelled.", isRateLimit: false });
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
        message: err instanceof Error ? err.message : "Evaluation stream failed.",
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

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-950">
      <HealthBanner
        state={healthState}
        attempt={healthAttempt}
        onRetry={() => void checkHealthOnce()}
      />

      <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-zinc-900 text-white">
              <Terminal className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold tracking-tight text-zinc-950">EvalBench</h1>
                <span className="rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-600">
                  v1.0
                </span>
              </div>
              <p className="text-[11px] text-zinc-500">
                LLM Prompt Regression &amp; Hybrid Eval Harness
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <HealthStatusPill state={healthState} />
            <button
              type="button"
              onClick={() => setIsByokOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
                hasByokKey
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                  : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              {hasByokKey ? "BYOK Key Active" : "API Key (BYOK)"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6">
        {/* Suite Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-zinc-500">
              <Layers className="h-3.5 w-3.5" />
              Test Suites
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {suites.map((suite) => {
                const isActive = suite.id === activeSuiteId;
                return (
                  <button
                    key={suite.id}
                    type="button"
                    disabled={isStreaming}
                    onClick={() => handleSelectSuite(suite.id)}
                    className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-60 ${
                      isActive
                        ? "border-zinc-900 bg-zinc-900 text-white"
                        : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50"
                    }`}
                  >
                    <span>{suite.name}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                        isActive
                          ? "bg-zinc-800 text-zinc-200"
                          : "bg-zinc-100 text-zinc-600"
                      }`}
                    >
                      {suite.test_case_count} cases
                      {suite.latest_pass_rate !== null
                        ? ` · ${suite.latest_pass_rate.toFixed(0)}%`
                        : ""}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {suitesError && (
          <div
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
          >
            {suitesError}
          </div>
        )}

        {loadingSuites || !suiteDetail ? (
          <div className="rounded-lg border border-zinc-200 bg-white px-6 py-16 text-center text-xs text-zinc-500">
            <Loader2 className="mx-auto mb-2.5 h-5 w-5 animate-spin text-zinc-400" />
            {healthState === "ready"
              ? "Loading evaluation suites and baseline run…"
              : "Waiting for backend engine to respond…"}
          </div>
        ) : (
          <>
            <PromptEditor
              suiteDescription={suiteDetail.description}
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
              onOpenAddCase={() => setIsAddCaseOpen(true)}
              onRunEvaluation={() => void handleRunEvaluation()}
              onCancelRun={handleCancelRun}
              isStreaming={isStreaming}
              isEngineReady={healthState === "ready"}
              validationError={validationError}
              runError={runError}
              onOpenByok={() => setIsByokOpen(true)}
              hasByokKey={hasByokKey}
              testCaseCount={suiteDetail.test_cases.length}
            />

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

            <RunTrendChart runs={suiteDetail.runs} />

            <DiffMatrix
              runs={suiteDetail.runs}
              baselineId={baselineId}
              candidateId={candidateId}
              onBaselineChange={setBaselineId}
              onCandidateChange={setCandidateId}
            />
          </>
        )}
      </main>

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
