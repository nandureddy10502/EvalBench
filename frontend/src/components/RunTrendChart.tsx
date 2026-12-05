import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { EvalRunSummary } from "../types";

interface RunTrendChartProps {
  runs: EvalRunSummary[];
}

interface ChartPoint {
  shortLabel: string;
  fullLabel: string;
  passRate: number;
  avgLatencyMs: number;
  ratio: string;
}

export function RunTrendChart({ runs }: RunTrendChartProps) {
  const orderedRuns = [...runs]
    .filter((r) => r.status === "completed")
    .reverse();

  const data: ChartPoint[] = orderedRuns.map((run, idx) => ({
    shortLabel: `#${idx + 1} ${run.label.length > 14 ? `${run.label.slice(0, 14)}…` : run.label}`,
    fullLabel: run.label,
    passRate: Number(run.pass_rate.toFixed(1)),
    avgLatencyMs: run.avg_latency_ms,
    ratio: `${run.passed_cases}/${run.total_cases}`,
  }));

  return (
    <section className="rounded-lg border border-zinc-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-zinc-950">Run Trend</h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            Pass rate (%) and average latency (ms) across completed runs
          </p>
        </div>
        <div className="flex items-center gap-4 font-mono text-[11px] text-zinc-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-600" />
            Pass Rate (%)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-zinc-500" />
            Avg Latency (ms)
          </span>
        </div>
      </div>

      <div className="h-56 w-full px-3 py-4">
        {data.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-zinc-500">
            No completed runs recorded yet.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
              <XAxis
                dataKey="shortLabel"
                tick={{ fontSize: 11, fill: "#71717a", fontFamily: "JetBrains Mono, monospace" }}
                axisLine={{ stroke: "#e4e4e7" }}
                tickLine={false}
              />
              <YAxis
                yAxisId="left"
                domain={[0, 100]}
                tickFormatter={(v: number) => `${v}%`}
                tick={{ fontSize: 11, fill: "#059669", fontFamily: "JetBrains Mono, monospace" }}
                axisLine={false}
                tickLine={false}
                width={44}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                tickFormatter={(v: number) => `${v}ms`}
                tick={{ fontSize: 11, fill: "#71717a", fontFamily: "JetBrains Mono, monospace" }}
                axisLine={false}
                tickLine={false}
                width={56}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#ffffff",
                  borderColor: "#e4e4e7",
                  borderRadius: "6px",
                  fontSize: "12px",
                  fontFamily: "JetBrains Mono, monospace",
                  boxShadow: "0 4px 12px rgba(0,0,0,0.06)",
                }}
                formatter={(value: number, name: string): [string, string] =>
                  name === "passRate" ? [`${value}%`, "Pass Rate"] : [`${value} ms`, "Avg Latency"]
                }
                labelFormatter={(label, payload) => {
                  const pt = payload?.[0]?.payload as ChartPoint | undefined;
                  return pt ? `${pt.fullLabel} (${pt.ratio})` : String(label);
                }}
              />
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="passRate"
                stroke="#059669"
                strokeWidth={2}
                dot={{ r: 4, fill: "#059669", strokeWidth: 0 }}
                activeDot={{ r: 5 }}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="avgLatencyMs"
                stroke="#52525b"
                strokeWidth={1.75}
                strokeDasharray="4 3"
                dot={{ r: 3.5, fill: "#52525b", strokeWidth: 0 }}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}
