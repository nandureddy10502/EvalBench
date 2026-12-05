import { Fragment, useEffect, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  GitCompareArrows,
  Loader2,
} from "lucide-react";
import { compareRuns } from "../api/client";
import type { DiffStatus, EvalRunSummary, RunComparisonResponse } from "../types";

interface DiffMatrixProps {
  runs: EvalRunSummary[];
  baselineId: string;
  candidateId: string;
  onBaselineChange: (id: string) => void;
  onCandidateChange: (id: string) => void;
}

const DIFF_BADGE_STYLES: Record<DiffStatus, string> = {
  FIXED: "border-emerald-300 bg-emerald-50 text-emerald-800",
  REGRESSION: "border-red-300 bg-red-50 text-red-800",
  PASS: "border-zinc-200 bg-zinc-50 text-zinc-700",
  FAIL: "border-red-200 bg-red-50/40 text-red-700",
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
          setError(err instanceof Error ? err.message : "Failed to compare runs.");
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
    <section className="rounded-lg border border-zinc-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3">
        <div className="flex items-center gap-2">
          <GitCompareArrows className="h-4 w-4 text-zinc-700" />
          <div>
            <h2 className="text-sm font-semibold text-zinc-950">
              Regression Diff Matrix
            </h2>
            <p className="text-xs text-zinc-500">
              Side-by-side comparison across any two historical runs
            </p>
          </div>
        </div>

        {completedRuns.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Baseline run"
              value={baselineId}
              onChange={(e) => onBaselineChange(e.target.value)}
              className="max-w-[210px] rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 focus:border-zinc-400 focus:outline-none"
            >
              {completedRuns.map((run) => (
                <option key={run.id} value={run.id}>
                  Base: {run.label} ({run.pass_rate.toFixed(0)}%)
                </option>
              ))}
            </select>

            <ArrowRight className="h-3.5 w-3.5 text-zinc-400" />

            <select
              aria-label="Candidate run"
              value={candidateId}
              onChange={(e) => onCandidateChange(e.target.value)}
              className="max-w-[210px] rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 focus:border-zinc-400 focus:outline-none"
            >
              {completedRuns.map((run) => (
                <option key={run.id} value={run.id}>
                  Cand: {run.label} ({run.pass_rate.toFixed(0)}%)
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {completedRuns.length < 2 && (
        <div className="border-b border-zinc-200 bg-zinc-50/70 px-4 py-2.5 text-xs text-zinc-600">
          Tip: Click <span className="font-semibold text-zinc-900">Load Improved Prompt v2</span>{" "}
          and <span className="font-semibold text-zinc-900">Run Evaluation</span> above to compare
          your new candidate run against the pre-seeded Baseline Run v1.
        </div>
      )}

      {loading ? (
        <div className="px-4 py-10 text-center text-xs text-zinc-500">
          <Loader2 className="mx-auto mb-2 h-4 w-4 animate-spin text-zinc-400" />
          Computing regression diff…
        </div>
      ) : error ? (
        <div className="px-4 py-6 text-center text-xs text-red-600">{error}</div>
      ) : !comparison ? (
        <div className="px-4 py-8 text-center text-xs text-zinc-500">
          Select a baseline and candidate run to inspect diffs.
        </div>
      ) : (
        <div>
          <div className="grid grid-cols-2 gap-3 border-b border-zinc-200 bg-zinc-50/50 p-4 sm:grid-cols-4">
            <div className="rounded-md border border-zinc-200 bg-white p-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
                Pass-Rate Delta
              </p>
              <p
                className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
                  comparison.pass_rate_delta > 0
                    ? "text-emerald-700"
                    : comparison.pass_rate_delta < 0
                      ? "text-red-700"
                      : "text-zinc-900"
                }`}
              >
                {comparison.pass_rate_delta > 0 ? "+" : ""}
                {comparison.pass_rate_delta.toFixed(1)}%
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
                {comparison.baseline_run.pass_rate.toFixed(1)}% →{" "}
                {comparison.candidate_run.pass_rate.toFixed(1)}%
              </p>
            </div>

            <div className="rounded-md border border-zinc-200 bg-white p-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
                Avg Latency Delta
              </p>
              <p
                className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
                  comparison.avg_latency_delta_ms < 0
                    ? "text-emerald-700"
                    : comparison.avg_latency_delta_ms > 0
                      ? "text-zinc-900"
                      : "text-zinc-700"
                }`}
              >
                {comparison.avg_latency_delta_ms > 0 ? "+" : ""}
                {comparison.avg_latency_delta_ms} ms
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
                {comparison.baseline_run.avg_latency_ms}ms →{" "}
                {comparison.candidate_run.avg_latency_ms}ms
              </p>
            </div>

            <div className="rounded-md border border-emerald-200 bg-emerald-50/60 p-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-emerald-700">
                Fixed Cases
              </p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-emerald-800">
                {comparison.summary.fixed}
              </p>
              <p className="mt-0.5 text-[11px] text-emerald-700/80">
                Failed → Passed
              </p>
            </div>

            <div className="rounded-md border border-red-200 bg-red-50/60 p-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-red-700">
                Regressions
              </p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-red-800">
                {comparison.summary.regressions}
              </p>
              <p className="mt-0.5 text-[11px] text-red-700/80">
                Passed → Failed
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                  <th className="w-8 px-3 py-2.5" />
                  <th className="px-3 py-2.5">Test Case</th>
                  <th className="px-3 py-2.5">Diff Badge</th>
                  <th className="px-3 py-2.5">Baseline (vA)</th>
                  <th className="px-3 py-2.5">Candidate (vB)</th>
                  <th className="px-3 py-2.5 text-right">Latency Δ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {comparison.cases.map((item) => {
                  const isExpanded = expandedCaseId === item.case_id;
                  return (
                    <Fragment key={item.case_id}>
                      <tr
                        onClick={() =>
                          setExpandedCaseId((prev) =>
                            prev === item.case_id ? null : item.case_id
                          )
                        }
                        className={`cursor-pointer transition hover:bg-zinc-50 ${
                          item.diff_status === "FIXED"
                            ? "bg-emerald-50/25"
                            : item.diff_status === "REGRESSION"
                              ? "bg-red-50/25"
                              : ""
                        }`}
                      >
                        <td className="px-3 py-2.5 text-zinc-400">
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4 text-zinc-600" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-zinc-900">
                          {item.case_name}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${DIFF_BADGE_STYLES[item.diff_status]}`}
                          >
                            {item.diff_status}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-zinc-600">
                          {item.baseline ? (
                            <span>
                              {item.baseline.passed ? "PASS" : "FAIL"} · {item.baseline.judge_score}
                              /5 · {item.baseline.latency_ms}ms
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-zinc-800">
                          {item.candidate ? (
                            <span>
                              {item.candidate.passed ? "PASS" : "FAIL"} ·{" "}
                              {item.candidate.judge_score}/5 · {item.candidate.latency_ms}ms
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-[11px] tabular-nums text-zinc-600">
                          {item.latency_delta_ms !== null
                            ? `${item.latency_delta_ms > 0 ? "+" : ""}${item.latency_delta_ms} ms`
                            : "—"}
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-zinc-50/70">
                          <td colSpan={6} className="px-5 py-4">
                            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                              <div className="rounded-md border border-zinc-200 bg-white p-3">
                                <div className="mb-2 flex items-center justify-between">
                                  <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                                    Baseline: {comparison.baseline_run.label}
                                  </span>
                                  {item.baseline && (
                                    <span className="font-mono text-[11px] text-zinc-600">
                                      Score {item.baseline.judge_score}/5
                                    </span>
                                  )}
                                </div>
                                {item.baseline ? (
                                  <div className="space-y-2">
                                    <p className="text-xs text-zinc-700">
                                      {item.baseline.judge_reason}
                                    </p>
                                    {item.baseline.assertion_errors.length > 0 && (
                                      <ul className="rounded border border-red-200 bg-red-50/60 p-2 font-mono text-[11px] text-red-800">
                                        {item.baseline.assertion_errors.map((e, i) => (
                                          <li key={i}>• {e}</li>
                                        ))}
                                      </ul>
                                    )}
                                    <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded border border-zinc-200 bg-zinc-50 p-2.5 font-mono text-[11px] text-zinc-800">
                                      {item.baseline.output_text}
                                    </pre>
                                  </div>
                                ) : (
                                  <p className="text-xs text-zinc-400">Not present in baseline run.</p>
                                )}
                              </div>

                              <div className="rounded-md border border-zinc-200 bg-white p-3">
                                <div className="mb-2 flex items-center justify-between">
                                  <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                                    Candidate: {comparison.candidate_run.label}
                                  </span>
                                  {item.candidate && (
                                    <span className="font-mono text-[11px] text-zinc-600">
                                      Score {item.candidate.judge_score}/5
                                    </span>
                                  )}
                                </div>
                                {item.candidate ? (
                                  <div className="space-y-2">
                                    <p className="text-xs text-zinc-700">
                                      {item.candidate.judge_reason}
                                    </p>
                                    {item.candidate.assertion_errors.length > 0 && (
                                      <ul className="rounded border border-red-200 bg-red-50/60 p-2 font-mono text-[11px] text-red-800">
                                        {item.candidate.assertion_errors.map((e, i) => (
                                          <li key={i}>• {e}</li>
                                        ))}
                                      </ul>
                                    )}
                                    <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded border border-zinc-800 bg-zinc-950 p-2.5 font-mono text-[11px] text-zinc-100">
                                      {item.candidate.output_text}
                                    </pre>
                                  </div>
                                ) : (
                                  <p className="text-xs text-zinc-400">Not present in candidate run.</p>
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
