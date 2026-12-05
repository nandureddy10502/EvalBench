import { Fragment, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Loader2,
  XCircle,
} from "lucide-react";
import type { EvalResultItem, EvalRunSummary, TestCase } from "../types";

interface LiveResultsTableProps {
  testCases: TestCase[];
  runs: EvalRunSummary[];
  selectedRunId: string | null;
  onSelectRun: (runId: string) => void;
  results: EvalResultItem[];
  isLoadingRun: boolean;
  isStreaming: boolean;
  streamTotalCases: number;
  streamLabel: string;
}

function tryPrettyJson(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export function LiveResultsTable({
  testCases,
  runs,
  selectedRunId,
  onSelectRun,
  results,
  isLoadingRun,
  isStreaming,
  streamTotalCases,
  streamLabel,
}: LiveResultsTableProps) {
  const [expandedCaseId, setExpandedCaseId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const selectedRun = runs.find((r) => r.id === selectedRunId) ?? null;
  const caseById = new Map(testCases.map((tc) => [tc.id, tc]));

  const completedCount = results.length;
  const totalExpected = isStreaming ? Math.max(streamTotalCases, testCases.length) : completedCount;
  const passedCount = results.filter((r) => r.passed).length;
  const livePassRate =
    completedCount > 0 ? Math.round((passedCount / completedCount) * 1000) / 10 : 0;
  const liveAvgLatency =
    completedCount > 0
      ? Math.round(results.reduce((acc, item) => acc + item.latency_ms, 0) / completedCount)
      : 0;

  const progressPct =
    totalExpected > 0 ? Math.min(100, Math.round((completedCount / totalExpected) * 100)) : 0;

  const completedIds = new Set(results.map((r) => r.case_id));
  const pendingCases = isStreaming
    ? testCases.filter((tc) => !completedIds.has(tc.id))
    : [];

  const handleCopy = async (caseId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(caseId);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  return (
    <section className="rounded-lg border border-zinc-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-950">
              {isStreaming ? `Streaming: ${streamLabel}` : "Evaluation Results"}
            </h2>
            <p className="mt-0.5 font-mono text-xs text-zinc-500">
              {isStreaming ? (
                <>
                  {completedCount}/{totalExpected} completed · {passedCount} passed ·{" "}
                  {livePassRate.toFixed(1)}% live
                </>
              ) : selectedRun ? (
                <>
                  {selectedRun.passed_cases}/{selectedRun.total_cases} passed (
                  {selectedRun.pass_rate.toFixed(1)}%) · avg {selectedRun.avg_latency_ms}ms ·{" "}
                  {selectedRun.model_name}
                </>
              ) : (
                "No run selected"
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isStreaming ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-300 bg-zinc-100 px-2.5 py-1 font-mono text-xs font-medium text-zinc-800">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-700" />
              SSE Live ({completedCount}/{totalExpected})
            </span>
          ) : (
            runs.length > 0 && (
              <div className="flex items-center gap-2">
                <label
                  htmlFor="history-run-select"
                  className="text-xs font-medium text-zinc-500"
                >
                  Inspect Run:
                </label>
                <select
                  id="history-run-select"
                  value={selectedRunId ?? ""}
                  onChange={(e) => {
                    setExpandedCaseId(null);
                    onSelectRun(e.target.value);
                  }}
                  className="max-w-[260px] rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 focus:border-zinc-400 focus:outline-none"
                >
                  {runs.map((run) => (
                    <option key={run.id} value={run.id}>
                      {run.label} ({run.passed_cases}/{run.total_cases} · {run.pass_rate.toFixed(0)}%)
                    </option>
                  ))}
                </select>
              </div>
            )
          )}
        </div>
      </div>

      {isStreaming && (
        <div className="border-b border-zinc-200 bg-zinc-50/70 px-4 py-2">
          <div className="mb-1 flex items-center justify-between font-mono text-[11px] text-zinc-600">
            <span>
              Executing async bounded queue (Semaphore 2) · avg {liveAvgLatency}ms
            </span>
            <span>{progressPct}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200">
            <div
              className="h-full bg-zinc-900 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
              <th className="w-8 px-3 py-2.5" />
              <th className="px-3 py-2.5">Test Case</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5">Deterministic</th>
              <th className="px-3 py-2.5">Judge Score</th>
              <th className="px-3 py-2.5 text-right">Latency</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200">
            {isLoadingRun && !isStreaming ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-zinc-500">
                  <Loader2 className="mx-auto mb-2 h-4 w-4 animate-spin text-zinc-400" />
                  Loading run results…
                </td>
              </tr>
            ) : results.length === 0 && pendingCases.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-zinc-500">
                  No evaluation results yet. Click <span className="font-semibold text-zinc-800">Run Evaluation</span> to stream results live.
                </td>
              </tr>
            ) : (
              <>
                {results.map((row) => {
                  const isExpanded = expandedCaseId === row.case_id;
                  const tc = caseById.get(row.case_id);
                  return (
                    <Fragment key={row.case_id}>
                      <tr
                        onClick={() =>
                          setExpandedCaseId((prev) =>
                            prev === row.case_id ? null : row.case_id
                          )
                        }
                        className="cursor-pointer transition hover:bg-zinc-50"
                      >
                        <td className="px-3 py-3 text-zinc-400">
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4 text-zinc-600" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-medium text-zinc-900">{row.case_name}</div>
                          <div className="mt-0.5 line-clamp-1 max-w-md text-[11px] text-zinc-500">
                            {row.judge_reason}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          {row.passed ? (
                            <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" />
                              PASS
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-red-700">
                              <XCircle className="h-3 w-3" />
                              FAIL
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          {row.deterministic_passed ? (
                            <span className="inline-flex items-center rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] text-zinc-700">
                              All checks OK
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded border border-red-200 bg-red-50/70 px-2 py-0.5 font-mono text-[11px] font-medium text-red-700">
                              {row.assertion_errors.length}{" "}
                              {row.assertion_errors.length === 1 ? "error" : "errors"}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                              row.judge_score >= 4
                                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                : row.judge_score === 3
                                  ? "border-amber-200 bg-amber-50 text-amber-800"
                                  : "border-red-200 bg-red-50 text-red-800"
                            }`}
                          >
                            {row.judge_score} / 5
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-zinc-700">
                          {row.latency_ms} ms
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-zinc-50/70">
                          <td colSpan={6} className="px-5 py-4">
                            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                              <div className="space-y-3">
                                <div>
                                  <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                                    LLM-as-a-Judge Rationale
                                  </h4>
                                  <p className="rounded-md border border-zinc-200 bg-white p-2.5 text-xs leading-relaxed text-zinc-800">
                                    {row.judge_reason}
                                  </p>
                                </div>

                                {row.assertion_errors.length > 0 && (
                                  <div>
                                    <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-red-600">
                                      Deterministic Assertion Failures
                                    </h4>
                                    <ul className="space-y-1 rounded-md border border-red-200 bg-red-50/60 p-2.5 font-mono text-[11px] text-red-800">
                                      {row.assertion_errors.map((err, idx) => (
                                        <li key={idx}>• {err}</li>
                                      ))}
                                    </ul>
                                  </div>
                                )}

                                {tc && (
                                  <div className="space-y-2">
                                    <div>
                                      <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                                        Test Input
                                      </h4>
                                      <pre className="whitespace-pre-wrap rounded-md border border-zinc-200 bg-white p-2.5 font-mono text-[11px] text-zinc-700">
                                        {tc.input_text}
                                      </pre>
                                    </div>
                                    <div>
                                      <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                                        Grading Rubric
                                      </h4>
                                      <p className="text-xs text-zinc-600">{tc.rubric}</p>
                                    </div>
                                  </div>
                                )}
                              </div>

                              <div>
                                <div className="mb-1 flex items-center justify-between">
                                  <h4 className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                                    Raw Model Output
                                  </h4>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleCopy(row.case_id, row.output_text);
                                    }}
                                    className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-0.5 text-[11px] text-zinc-600 hover:bg-zinc-100"
                                  >
                                    {copiedId === row.case_id ? (
                                      <>
                                        <Check className="h-3 w-3 text-emerald-600" />
                                        Copied
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="h-3 w-3" />
                                        Copy
                                      </>
                                    )}
                                  </button>
                                </div>
                                <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-md border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs leading-relaxed text-zinc-100">
                                  {tryPrettyJson(row.output_text)}
                                </pre>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}

                {pendingCases.map((tc) => (
                  <tr key={`pending-${tc.id}`} className="bg-zinc-50/40 text-zinc-400">
                    <td className="px-3 py-3">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-400" />
                    </td>
                    <td className="px-3 py-3 font-medium text-zinc-500">{tc.name}</td>
                    <td className="px-3 py-3">
                      <span className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-0.5 font-mono text-[11px] text-zinc-500">
                        <Clock className="h-3 w-3" />
                        RUNNING
                      </span>
                    </td>
                    <td className="px-3 py-3 font-mono text-[11px]">—</td>
                    <td className="px-3 py-3 font-mono text-[11px]">—</td>
                    <td className="px-3 py-3 text-right font-mono text-[11px]">—</td>
                  </tr>
                ))}
              </>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
