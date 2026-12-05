import { Fragment, useState } from "react";
import { Check, ChevronDown, ChevronRight, Copy, Loader2 } from "lucide-react";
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
  const resultByCaseId = new Map(results.map((r) => [r.case_id, r]));

  const completedCount = results.length;
  const totalExpected = isStreaming ? Math.max(streamTotalCases, testCases.length) : completedCount;
  const passedCount = results.filter((r) => r.passed).length;
  const livePassRate =
    completedCount > 0 ? Math.round((passedCount / completedCount) * 1000) / 10 : 0;
  const liveAvgLatency =
    completedCount > 0
      ? Math.round(results.reduce((acc, item) => acc + item.latency_ms, 0) / completedCount)
      : 0;

  const progressFraction = totalExpected > 0 ? Math.min(1, completedCount / totalExpected) : 0;

  const completedIds = new Set(results.map((r) => r.case_id));
  const pendingCases = isStreaming ? testCases.filter((tc) => !completedIds.has(tc.id)) : [];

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
    <section className="overflow-hidden rounded-2xl border bench-hairline bg-[#19191b]">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b bench-hairline px-5 py-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-sm font-medium text-[#ededed]">
              {isStreaming ? `Streaming ${streamLabel}` : "Test case results"}
            </h2>

            {/* Signature micro-verdict matrix strip */}
            {testCases.length > 0 && (
              <div
                className="flex items-center gap-1"
                aria-label="Per-case verdict strip"
              >
                {testCases.map((tc) => {
                  const res = resultByCaseId.get(tc.id);
                  const cellColor = !res
                    ? "bg-[#232325] border-[#ededed]/10"
                    : res.passed
                      ? "bg-[#4cc38a] border-[#4cc38a]"
                      : "bg-[#e5484d] border-[#e5484d]";
                  return (
                    <span
                      key={tc.id}
                      title={`${tc.name}: ${!res ? "Pending" : res.passed ? "Pass" : "Fail"}`}
                      className={`h-2.5 w-2.5 rounded-[3px] border transition-colors duration-200 ease-bench ${cellColor}`}
                    />
                  );
                })}
              </div>
            )}
          </div>

          <p className="font-mono text-xs tabular-nums text-[#85858b]">
            {isStreaming ? (
              <>
                {completedCount} of {totalExpected} complete · {passedCount} passed ·{" "}
                {livePassRate.toFixed(1)}% · avg {liveAvgLatency.toLocaleString()} ms
              </>
            ) : selectedRun ? (
              <>
                {selectedRun.passed_cases} of {selectedRun.total_cases} passed (
                {selectedRun.pass_rate.toFixed(1)}%) · avg{" "}
                {selectedRun.avg_latency_ms.toLocaleString()} ms · {selectedRun.model_name}
              </>
            ) : (
              "No run selected"
            )}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {isStreaming ? (
            <div className="inline-flex h-8 items-center gap-2 rounded-lg border bench-hairline bg-[#232325] px-3 font-mono text-xs tabular-nums text-[#ededed]">
              <Loader2 className="h-4 w-4 animate-spin text-[#38bdf8]" strokeWidth={1.5} />
              <span>
                Live {completedCount}/{totalExpected}
              </span>
            </div>
          ) : (
            runs.length > 0 && (
              <div className="flex items-center gap-2">
                <label htmlFor="history-run-select" className="text-xs text-[#85858b]">
                  Run
                </label>
                <select
                  id="history-run-select"
                  value={selectedRunId ?? ""}
                  onChange={(e) => {
                    setExpandedCaseId(null);
                    onSelectRun(e.target.value);
                  }}
                  className="h-8 max-w-[260px] rounded-lg border bench-hairline-strong bg-[#232325] px-3 text-xs text-[#ededed] transition-colors duration-150 ease-bench focus:border-[#ededed]/30 focus:outline-none"
                >
                  {runs.map((run) => (
                    <option key={run.id} value={run.id} className="bg-[#19191b] text-[#ededed]">
                      {run.label} · {run.pass_rate.toFixed(1)}%
                    </option>
                  ))}
                </select>
              </div>
            )
          )}
        </div>
      </div>

      {isStreaming && (
        <div className="border-b bench-hairline bg-[#141415] px-5 py-3">
          <div className="mb-2 flex items-center justify-between font-mono text-xs tabular-nums text-[#85858b]">
            <span>Bounded async queue · Semaphore(2)</span>
            <span className="text-[#ededed]">{Math.round(progressFraction * 100)}%</span>
          </div>
          <div className="h-1 w-full overflow-hidden rounded-sm bg-[#232325]">
            <div
              className="h-full w-full origin-left bg-[#38bdf8] transition-transform duration-300 ease-bench"
              style={{ transform: `scaleX(${progressFraction})` }}
            />
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b bench-hairline bg-[#141415]/60 text-xs font-medium text-[#85858b]">
              <th className="w-10 px-4 py-3" />
              <th className="px-4 py-3 font-medium">Test case</th>
              <th className="w-28 px-4 py-3 font-medium">Verdict</th>
              <th className="w-36 px-4 py-3 font-medium">Assertions</th>
              <th className="w-28 px-4 py-3 font-medium">Judge</th>
              <th className="w-28 px-4 py-3 text-right font-medium">Latency</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ededed]/[0.06]">
            {isLoadingRun && !isStreaming ? (
              <tr>
                <td colSpan={6} className="px-5 py-12 text-center text-xs text-[#85858b]">
                  <Loader2
                    className="mx-auto mb-2 h-4 w-4 animate-spin text-[#85858b]"
                    strokeWidth={1.5}
                  />
                  Loading run results…
                </td>
              </tr>
            ) : results.length === 0 && pendingCases.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-12 text-center text-xs text-[#85858b]">
                  Run an evaluation above to stream graded results row by row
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
                        tabIndex={0}
                        onClick={() =>
                          setExpandedCaseId((prev) => (prev === row.case_id ? null : row.case_id))
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setExpandedCaseId((prev) =>
                              prev === row.case_id ? null : row.case_id
                            );
                          }
                        }}
                        className={`cursor-pointer transition-colors duration-150 ease-bench focus:outline-none focus-visible:bg-[#232325] ${
                          isExpanded ? "bg-[#232325]/80" : "hover:bg-[#232325]/45"
                        }`}
                      >
                        <td className="px-4 py-3 text-[#85858b]">
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4 text-[#ededed]" strokeWidth={1.5} />
                          ) : (
                            <ChevronRight className="h-4 w-4" strokeWidth={1.5} />
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-sm font-medium text-[#ededed]">{row.case_name}</div>
                          <div className="mt-1 line-clamp-1 max-w-xl text-xs text-[#85858b]">
                            {row.judge_reason}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-2 text-xs font-medium">
                            <span
                              className={`h-2 w-2 rounded-full ${
                                row.passed ? "bg-[#4cc38a]" : "bg-[#e5484d]"
                              }`}
                            />
                            <span className={row.passed ? "text-[#4cc38a]" : "text-[#e5484d]"}>
                              {row.passed ? "Pass" : "Fail"}
                            </span>
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums">
                          {row.deterministic_passed ? (
                            <span className="text-[#a1a1a6]">Passed</span>
                          ) : (
                            <span className="text-[#e5484d]">
                              {row.assertion_errors.length}{" "}
                              {row.assertion_errors.length === 1 ? "failure" : "failures"}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-medium tabular-nums">
                          <span
                            className={
                              row.judge_score >= 4
                                ? "text-[#4cc38a]"
                                : row.judge_score === 3
                                  ? "text-[#e5a93c]"
                                  : "text-[#e5484d]"
                            }
                          >
                            {row.judge_score} / 5
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#a1a1a6]">
                          {row.latency_ms.toLocaleString()} ms
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-[#141415]">
                          <td colSpan={6} className="p-5">
                            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                              <div className="space-y-4">
                                <div className="space-y-2">
                                  <h4 className="text-xs font-medium text-[#85858b]">
                                    Judge rationale
                                  </h4>
                                  <p className="rounded-lg border bench-hairline bg-[#19191b] p-3 text-xs leading-5 text-[#ededed]">
                                    {row.judge_reason}
                                  </p>
                                </div>

                                {row.assertion_errors.length > 0 && (
                                  <div className="space-y-2">
                                    <h4 className="text-xs font-medium text-[#e5484d]">
                                      Assertion failures
                                    </h4>
                                    <ul className="space-y-1 rounded-lg border border-[#e5484d]/25 bg-[#e5484d]/10 p-3 font-mono text-xs text-[#ededed]">
                                      {row.assertion_errors.map((err, idx) => (
                                        <li key={idx} className="leading-5">
                                          {err}
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                )}

                                {tc && (
                                  <div className="space-y-3">
                                    <div className="space-y-2">
                                      <h4 className="text-xs font-medium text-[#85858b]">
                                        Test input
                                      </h4>
                                      <pre className="whitespace-pre-wrap rounded-lg border bench-hairline bg-[#19191b] p-3 font-mono text-xs leading-5 text-[#a1a1a6]">
                                        {tc.input_text}
                                      </pre>
                                    </div>
                                    <div className="space-y-1">
                                      <h4 className="text-xs font-medium text-[#85858b]">
                                        Grading rubric
                                      </h4>
                                      <p className="text-xs leading-5 text-[#a1a1a6]">
                                        {tc.rubric}
                                      </p>
                                    </div>
                                  </div>
                                )}
                              </div>

                              <div className="flex flex-col space-y-2">
                                <div className="flex items-center justify-between">
                                  <h4 className="text-xs font-medium text-[#85858b]">
                                    Raw model output
                                  </h4>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleCopy(row.case_id, row.output_text);
                                    }}
                                    className="inline-flex h-7 items-center gap-2 rounded-md border bench-hairline bg-[#19191b] px-2 text-xs text-[#a1a1a6] transition-colors duration-150 ease-bench hover:bg-[#232325] hover:text-[#ededed]"
                                  >
                                    {copiedId === row.case_id ? (
                                      <>
                                        <Check
                                          className="h-4 w-4 text-[#4cc38a]"
                                          strokeWidth={1.5}
                                        />
                                        Copied
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="h-4 w-4" strokeWidth={1.5} />
                                        Copy
                                      </>
                                    )}
                                  </button>
                                </div>
                                <pre className="max-h-72 flex-1 overflow-auto whitespace-pre-wrap rounded-lg border bench-hairline bg-[#0f0f10] p-4 font-mono text-xs leading-5 text-[#ededed]">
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
                  <tr key={`pending-${tc.id}`} className="text-[#85858b]">
                    <td className="px-4 py-3">
                      <Loader2 className="h-4 w-4 animate-spin text-[#85858b]" strokeWidth={1.5} />
                    </td>
                    <td className="px-4 py-3 text-sm text-[#a1a1a6]">{tc.name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[#85858b]">Queued</td>
                    <td className="px-4 py-3 font-mono text-xs">—</td>
                    <td className="px-4 py-3 font-mono text-xs">—</td>
                    <td className="px-4 py-3 text-right font-mono text-xs">—</td>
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
