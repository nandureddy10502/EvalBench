import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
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
  const orderedRuns = [...runs].filter((r) => r.status === "completed").reverse();

  const data: ChartPoint[] = orderedRuns.map((run, idx) => ({
    shortLabel:
      run.label.length > 14 ? `#${idx + 1} ${run.label.slice(0, 12)}…` : `#${idx + 1} ${run.label}`,
    fullLabel: run.label,
    passRate: Number(run.pass_rate.toFixed(1)),
    avgLatencyMs: run.avg_latency_ms,
    ratio: `${run.passed_cases}/${run.total_cases}`,
  }));

  const latest = orderedRuns[orderedRuns.length - 1] ?? null;
  const baseline = orderedRuns[0] ?? null;
  const deltaVsBaseline =
    latest && baseline && orderedRuns.length > 1
      ? Number((latest.pass_rate - baseline.pass_rate).toFixed(1))
      : null;

  return (
    <section className="flex flex-col rounded-2xl border bench-hairline bg-[#19191b] p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs text-[#85858b]">Pass rate &amp; latency trend</p>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="font-mono text-[28px] font-medium leading-none tabular-nums text-[#ededed]">
              {latest ? `${latest.pass_rate.toFixed(1)}%` : "—"}
            </span>
            {deltaVsBaseline !== null && baseline && (
              <span
                className={`font-mono text-xs tabular-nums ${
                  deltaVsBaseline > 0
                    ? "text-[#4cc38a]"
                    : deltaVsBaseline < 0
                      ? "text-[#e5484d]"
                      : "text-[#85858b]"
                }`}
              >
                {deltaVsBaseline > 0 ? "+" : ""}
                {deltaVsBaseline.toFixed(1)}% vs {baseline.label}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-4 font-mono text-xs text-[#85858b]">
          <span className="inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#4cc38a]" />
            Pass rate
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#38bdf8]" />
            Avg latency
          </span>
        </div>
      </div>

      <div className="mt-5 h-72 w-full">
        {data.length === 0 ? (
          <div className="flex h-full items-center justify-center rounded-xl border bench-hairline bg-[#141415] text-xs text-[#85858b]">
            No completed runs recorded
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 8, right: 12, left: -8, bottom: 4 }}>
              <defs>
                <linearGradient id="passRateFade" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#4cc38a" stopOpacity={0.18} />
                  <stop offset="100%" stopColor="#4cc38a" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="rgba(237, 237, 237, 0.06)"
                vertical={false}
              />
              <XAxis
                dataKey="shortLabel"
                tick={{ fontSize: 11, fill: "#85858b", fontFamily: "IBM Plex Mono, monospace" }}
                axisLine={{ stroke: "rgba(237, 237, 237, 0.08)" }}
                tickLine={false}
              />
              <YAxis
                yAxisId="left"
                domain={[0, 100]}
                tickFormatter={(v: number) => `${v}%`}
                tick={{ fontSize: 11, fill: "#85858b", fontFamily: "IBM Plex Mono, monospace" }}
                axisLine={false}
                tickLine={false}
                width={48}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                tickFormatter={(v: number) => `${v.toLocaleString()}ms`}
                tick={{ fontSize: 11, fill: "#85858b", fontFamily: "IBM Plex Mono, monospace" }}
                axisLine={false}
                tickLine={false}
                width={64}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#141415",
                  borderColor: "rgba(237, 237, 237, 0.14)",
                  borderRadius: "8px",
                  fontSize: "12px",
                  fontFamily: "IBM Plex Mono, monospace",
                  color: "#ededed",
                }}
                itemStyle={{ color: "#ededed" }}
                labelStyle={{ color: "#a1a1a6", marginBottom: "4px" }}
                formatter={(value: number, name: string): [string, string] =>
                  name === "passRate"
                    ? [`${value.toFixed(1)}%`, "Pass rate"]
                    : [`${value.toLocaleString()} ms`, "Avg latency"]
                }
                labelFormatter={(label, payload) => {
                  const pt = payload?.[0]?.payload as ChartPoint | undefined;
                  return pt ? `${pt.fullLabel} (${pt.ratio})` : String(label);
                }}
              />
              <Area
                yAxisId="left"
                type="monotone"
                dataKey="passRate"
                stroke="#4cc38a"
                strokeWidth={2}
                fill="url(#passRateFade)"
                dot={{ r: 4, fill: "#4cc38a", stroke: "#19191b", strokeWidth: 2 }}
                activeDot={{ r: 5, fill: "#4cc38a", stroke: "#ededed", strokeWidth: 1.5 }}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="avgLatencyMs"
                stroke="#38bdf8"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                dot={{ r: 3.5, fill: "#38bdf8", stroke: "#19191b", strokeWidth: 2 }}
                activeDot={{ r: 5, fill: "#38bdf8", stroke: "#ededed", strokeWidth: 1.5 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}
