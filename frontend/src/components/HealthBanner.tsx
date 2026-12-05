import { Loader2, RefreshCw } from "lucide-react";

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
      className="border-b bench-hairline bg-[#19191b] px-6 py-2 text-xs text-[#ededed]"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {state === "waking" ? (
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#e5a93c]" />
          ) : (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#a1a1a6]" strokeWidth={1.5} />
          )}
          <span className="font-medium text-[#ededed]">
            {state === "waking"
              ? "Waking up free-tier server…"
              : "Connecting to EvalBench engine…"}
          </span>
          <span className="hidden text-[#85858b] sm:inline">
            Render free-tier instances sleep after inactivity — retrying automatically
            {attempt > 1 ? ` (check ${attempt})` : ""}
          </span>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex h-7 items-center gap-2 rounded-md border bench-hairline-strong bg-[#232325] px-2 text-xs font-medium text-[#ededed] transition-colors duration-150 ease-bench hover:bg-[#2c2c2f] active:scale-[0.98]"
        >
          <RefreshCw className="h-4 w-4 text-[#a1a1a6]" strokeWidth={1.5} />
          Retry
        </button>
      </div>
    </div>
  );
}

interface HealthStatusIndicatorProps {
  state: HealthState;
}

export function HealthStatusIndicator({ state }: HealthStatusIndicatorProps) {
  if (state === "ready") {
    return (
      <div className="flex items-center gap-2 text-xs text-[#a1a1a6]">
        <span className="h-2 w-2 shrink-0 rounded-full bg-[#4cc38a]" />
        <span className="text-[#ededed]">Engine ready</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 text-xs text-[#a1a1a6]">
      <span className="h-2 w-2 shrink-0 rounded-full bg-[#e5a93c]" />
      <span>Waking server…</span>
    </div>
  );
}
