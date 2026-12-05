import { Fragment, useEffect, useState } from "react";
import { ArrowRight, ChevronDown, ChevronRight, Loader2 } from "lucide-react";
import { compareRuns } from "../api/client";
import type { DiffStatus, EvalRunSummary, RunComparisonResponse } from "../types";

interface DiffMatrixProps {
  runs: EvalRunSummary[];
  baselineId: string;
  candidateId: string;
  onBaselineChange: (id: string) => void;
  onCandidateChange: (id: string) => void;
}

const DIFF_TEXT_STYLES: Record<DiffStatus, { dot: string; text: string; rail: string }> = {
  FIXED: {
    dot: "bg-[#4cc38a]",
    text: "text-[#4cc38a]",
    rail: "border-l-2 border-l-[#4cc38a]",
  },
  REGRESSION: {
    dot: "bg-[#e5484d]",
    text: "text-[#e5484d]",
    rail: "border-l-2 border-l-[#e5484d]",
  },
  PASS: {
    dot: "bg-[#85858b]",
    text: "text-[#a1a1a6]",
    rail: "border-l-2 border-l-transparent",
  },
  FAIL: {
    dot: "bg-[#e5484d]/60",
    text: "text-[#e5484d]/80",
    rail: "border-l-2 border-l-transparent",
  },
};

export function DiffMatrix({
  runs,
  baselineId,
  candidateId,
  onBaselineChange,
  onCandidateChange,
}: DiffMatrixProps) {
  const [comparison, setComparison] = useState<RunComparisonResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedCaseId, setExpandedCaseId] = useState<string | null>(null);

  useEffect(() => {
    if (!baselineId || !candidateId) {
      setComparison(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    compareRuns(baselineId, candidateId)
      .then((res) => {
        if (!cancelled) {
          setComparison(res);
          setExpandedCaseId(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to compare runs");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [baselineId, candidateId]);

  const completedRuns = runs.filter((r) => r.status === "completed");

  return (
    <section className="overflow-hidden rounded-2xl border bench-hairline bg-[#19191b]">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b bench-hairline px-5 py-4">
        <div>
          <h2 className="text-sm font-medium text-[#ededed]">Regression diff</h2>
          <p className="mt-1 text-xs text-[#85858b]">
            Side-by-side verdict comparison across any two runs in this suite
          </p>
        </div>

        {completedRuns.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Baseline run"
              value={baselineId}
              onChange={(e) => onBaselineChange(e.target.value)}
              className="h-8 max-w-[220px] rounded-lg border bench-hairline-strong bg-[#232325] px-3 text-xs text-[#ededed] transition-colors duration-150 ease-bench focus:border-[#ededed]/30 focus:outline-none"
            >
              {completedRuns.map((run) => (
                <option key={run.id} value={run.id} className="bg-[#19191b] text-[#ededed]">
                  {run.label} · {run.pass_rate.toFixed(1)}%
                </option>
              ))}
            </select>

            <ArrowRight className="h-4 w-4 shrink-0 text-[#85858b]" strokeWidth={1.5} />

            <select
              aria-label="Candidate run"
              value={candidateId}
              onChange={(e) => onCandidateChange(e.target.value)}
              className="h-8 max-w-[220px] rounded-lg border bench-hairline-strong bg-[#232325] px-3 text-xs text-[#ededed] transition-colors duration-150 ease-bench focus:border-[#ededed]/30 focus:outline-none"
            >
              {completedRuns.map((run) => (
                <option key={run.id} value={run.id} className="bg-[#19191b] text-[#ededed]">
                  {run.label} · {run.pass_rate.toFixed(1)}%
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {completedRuns.length < 2 && (
        <div className="border-b bench-hairline bg-[#141415] px-5 py-3 text-xs text-[#a1a1a6]">
          Load Improved Prompt v2 and run an evaluation above to diff a candidate run against{" "}
          {completedRuns[0]?.label ?? "the baseline run"}
        </div>
      )}

      {loading ? (
        <div className="px-5 py-12 text-center text-xs text-[#85858b]">
          <Loader2
            className="mx-auto mb-2 h-4 w-4 animate-spin text-[#85858b]"
            strokeWidth={1.5}
          />
          Computing regression diff…
        </div>
      ) : error ? (
        <div className="px-5 py-8 text-center text-xs text-[#e5484d]">{error}</div>
      ) : !comparison ? (
        <div className="px-5 py-10 text-center text-xs text-[#85858b]">
          Select a baseline and candidate run to inspect diffs
        </div>
      ) : (
        <div>
          <div className="grid grid-cols-2 gap-4 border-b bench-hairline bg-[#141415]/60 p-5 sm:grid-cols-4">
            <div className="rounded-xl border bench-hairline bg-[#19191b] p-4">
              <p className="text-xs text-[#85858b]">Pass rate delta</p>
              <p
                className={`mt-2 font-mono text-2xl font-medium leading-none tabular-nums ${
                  comparison.pass_rate_delta > 0
                    ? "text-[#4cc38a]"
                    : comparison.pass_rate_delta < 0
                      ? "text-[#e5484d]"
                      : "text-[#ededed]"
                }`}
              >
                {comparison.pass_rate_delta > 0 ? "+" : ""}
                {comparison.pass_rate_delta.toFixed(1)}%
              </p>
              <p className="mt-2 font-mono text-xs tabular-nums text-[#85858b]">
                {comparison.baseline_run.pass_rate.toFixed(1)}% →{" "}
                {comparison.candidate_run.pass_rate.toFixed(1)}%
              </p>
            </div>

            <div className="rounded-xl border bench-hairline bg-[#19191b] p-4">
              <p className="text-xs text-[#85858b]">Latency delta</p>
              <p
                className={`mt-2 font-mono text-2xl font-medium leading-none tabular-nums ${
                  comparison.avg_latency_delta_ms < 0
                    ? "text-[#4cc38a]"
                    : "text-[#ededed]"
                }`}
              >
                {comparison.avg_latency_delta_ms > 0 ? "+" : ""}
                {comparison.avg_latency_delta_ms.toLocaleString()} ms
              </p>
              <p className="mt-2 font-mono text-xs tabular-nums text-[#85858b]">
                {comparison.baseline_run.avg_latency_ms.toLocaleString()} →{" "}
                {comparison.candidate_run.avg_latency_ms.toLocaleString()} ms
              </p>
            </div>

            <div className="rounded-xl border bench-hairline bg-[#19191b] p-4">
              <p className="text-xs text-[#85858b]">Fixed</p>
              <p
                className={`mt-2 font-mono text-2xl font-medium leading-none tabular-nums ${
                  comparison.summary.fixed > 0 ? "text-[#4cc38a]" : "text-[#ededed]"
                }`}
              >
                {comparison.summary.fixed}
              </p>
              <p className="mt-2 text-xs text-[#85858b]">
                Failed → Passed vs baseline
              </p>
            </div>

            <div className="rounded-xl border bench-hairline bg-[#19191b] p-4">
              <p className="text-xs text-[#85858b]">Regressions</p>
              <p
                className={`mt-2 font-mono text-2xl font-medium leading-none tabular-nums ${
                  comparison.summary.regressions > 0 ? "text-[#e5484d]" : "text-[#ededed]"
                }`}
              >
                {comparison.summary.regressions}
              </p>
              <p className="mt-2 text-xs text-[#85858b]">
                Passed → Failed vs baseline
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b bench-hairline bg-[#141415]/60 text-xs font-medium text-[#85858b]">
                  <th className="w-10 px-4 py-3" />
                  <th className="px-4 py-3 font-medium">Test case</th>
                  <th className="w-36 px-4 py-3 font-medium">Diff</th>
                  <th className="w-44 px-4 py-3 font-medium">Baseline</th>
                  <th className="w-44 px-4 py-3 font-medium">Candidate</th>
                  <th className="w-32 px-4 py-3 text-right font-medium">Latency delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ededed]/[0.06]">
                {comparison.cases.map((item) => {
                  const isExpanded = expandedCaseId === item.case_id;
                  const style = DIFF_TEXT_STYLES[item.diff_status];
                  return (
                    <Fragment key={item.case_id}>
                      <tr
                        tabIndex={0}
                        onClick={() =>
                          setExpandedCaseId((prev) => (prev === item.case_id ? null : item.case_id))
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setExpandedCaseId((prev) =>
                              prev === item.case_id ? null : item.case_id
                            );
                          }
                        }}
                        className={`cursor-pointer transition-colors duration-150 ease-bench focus:outline-none focus-visible:bg-[#232325] ${style.rail} ${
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
                        <td className="px-4 py-3 text-sm font-medium text-[#ededed]">
                          {item.case_name}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-2 font-mono text-xs font-medium">
                            <span className={`h-2 w-2 rounded-full ${style.dot}`} />
                            <span className={style.text}>{item.diff_status}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#85858b]">
                          {item.baseline
                            ? `${item.baseline.passed ? "Pass" : "Fail"} · ${item.baseline.judge_score}/5 · ${item.baseline.latency_ms.toLocaleString()} ms`
                            : "—"}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#ededed]">
                          {item.candidate
                            ? `${item.candidate.passed ? "Pass" : "Fail"} · ${item.candidate.judge_score}/5 · ${item.candidate.latency_ms.toLocaleString()} ms`
                            : "—"}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#a1a1a6]">
                          {item.latency_delta_ms !== null
                            ? `${item.latency_delta_ms > 0 ? "+" : ""}${item.latency_delta_ms.toLocaleString()} ms`
                            : "—"}
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-[#141415]">
                          <td colSpan={6} className="p-5">
                            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                              <div className="rounded-xl border bench-hairline bg-[#19191b] p-4">
                                <div className="mb-3 flex items-center justify-between gap-2">
                                  <span className="text-xs font-medium text-[#a1a1a6]">
                                    Baseline · {comparison.baseline_run.label}
                                  </span>
                                  {item.baseline && (
                                    <span className="font-mono text-xs tabular-nums text-[#85858b]">
                                      {item.baseline.judge_score} / 5
                                    </span>
                                  )}
                                </div>
                                {item.baseline ? (
                                  <div className="space-y-3">
                                    <p className="text-xs leading-5 text-[#a1a1a6]">
                                      {item.baseline.judge_reason}
                                    </p>
                                    {item.baseline.assertion_errors.length > 0 && (
                                      <ul className="space-y-1 rounded-lg border border-[#e5484d]/25 bg-[#e5484d]/10 p-3 font-mono text-xs text-[#ededed]">
                                        {item.baseline.assertion_errors.map((e, i) => (
                                          <li key={i}>{e}</li>
                                        ))}
                                      </ul>
                                    )}
                                    <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-lg border bench-hairline bg-[#0f0f10] p-3 font-mono text-xs leading-5 text-[#a1a1a6]">
                                      {item.baseline.output_text}
                                    </pre>
                                  </div>
                                ) : (
                                  <p className="text-xs text-[#85858b]">
                                    Not present in baseline run
                                  </p>
                                )}
                              </div>

                              <div className="rounded-xl border bench-hairline bg-[#19191b] p-4">
                                <div className="mb-3 flex items-center justify-between gap-2">
                                  <span className="text-xs font-medium text-[#ededed]">
                                    Candidate · {comparison.candidate_run.label}
                                  </span>
                                  {item.candidate && (
                                    <span className="font-mono text-xs tabular-nums text-[#a1a1a6]">
                                      {item.candidate.judge_score} / 5
                                    </span>
                                  )}
                                </div>
                                {item.candidate ? (
                                  <div className="space-y-3">
                                    <p className="text-xs leading-5 text-[#ededed]">
                                      {item.candidate.judge_reason}
                                    </p>
                                    {item.candidate.assertion_errors.length > 0 && (
                                      <ul className="space-y-1 rounded-lg border border-[#e5484d]/25 bg-[#e5484d]/10 p-3 font-mono text-xs text-[#ededed]">
                                        {item.candidate.assertion_errors.map((e, i) => (
                                          <li key={i}>{e}</li>
                                        ))}
                                      </ul>
                                    )}
                                    <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-lg border bench-hairline bg-[#0f0f10] p-3 font-mono text-xs leading-5 text-[#ededed]">
                                      {item.candidate.output_text}
                                    </pre>
                                  </div>
                                ) : (
                                  <p className="text-xs text-[#85858b]">
                                    Not present in candidate run
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
