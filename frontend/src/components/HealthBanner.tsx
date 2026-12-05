import { AlertCircle, CheckCircle2, Loader2, RefreshCw } from "lucide-react";

export type HealthState = "checking" | "waking" | "ready";

interface HealthBannerProps {
  state: HealthState;
  attempt: number;
  onRetry: () => void;
}

export function HealthBanner({ state, attempt, onRetry }: HealthBannerProps) {
  if (state === "ready") return null;

  return (
    <div
      role="status"
      className="border-b border-amber-200 bg-amber-50/90 px-4 py-2 text-xs text-amber-900"
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {state === "waking" ? (
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
          ) : (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-amber-600" />
          )}
          <span className="font-medium">
            {state === "waking"
              ? "Waking up free-tier server…"
              : "Connecting to EvalBench engine…"}
          </span>
          <span className="hidden text-amber-700 sm:inline">
            Free-tier Render instances sleep after inactivity. Auto-refreshing once ready
            {attempt > 1 ? ` (check #${attempt})` : ""}.
          </span>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1 rounded border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-medium text-amber-900 transition hover:bg-amber-100"
        >
          <RefreshCw className="h-3 w-3" />
          Retry
        </button>
      </div>
    </div>
  );
}

interface HealthStatusPillProps {
  state: HealthState;
}

export function HealthStatusPill({ state }: HealthStatusPillProps) {
  if (state === "ready") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
        Engine Ready
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
      <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-600" />
      Waking Server…
    </span>
  );
}
