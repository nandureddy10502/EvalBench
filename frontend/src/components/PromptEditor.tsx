import type { KeyboardEvent } from "react";
import { AlertCircle, KeyRound, Play, Square } from "lucide-react";

const MODEL_OPTIONS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-flash-latest",
  "gemini-flash-lite-latest",
];

interface PromptEditorProps {
  promptText: string;
  onPromptChange: (value: string) => void;
  runLabel: string;
  onRunLabelChange: (value: string) => void;
  modelName: string;
  onModelChange: (value: string) => void;
  onLoadV1: () => void;
  onLoadV2: () => void;
  onRunEvaluation: () => void;
  onCancelRun: () => void;
  isStreaming: boolean;
  isEngineReady: boolean;
  validationError: string | null;
  runError: { message: string; isRateLimit: boolean } | null;
  onOpenByok: () => void;
  hasByokKey: boolean;
  activePreset: "v1" | "v2" | "custom";
}

export function PromptEditor({
  promptText,
  onPromptChange,
  runLabel,
  onRunLabelChange,
  modelName,
  onModelChange,
  onLoadV1,
  onLoadV2,
  onRunEvaluation,
  onCancelRun,
  isStreaming,
  isEngineReady,
  validationError,
  runError,
  onOpenByok,
  hasByokKey,
  activePreset,
}: PromptEditorProps) {
  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !isStreaming && isEngineReady) {
      e.preventDefault();
      onRunEvaluation();
    }
  };

  return (
    <section className="flex flex-col rounded-2xl border bench-hairline bg-[#19191b] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-sm font-medium text-[#ededed]">System prompt</h2>
          <span className="font-mono text-xs tabular-nums text-[#85858b]">
            {promptText.length.toLocaleString()} chars
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isStreaming}
            onClick={onLoadV1}
            className={`h-8 rounded-lg border px-3 text-xs font-medium transition-colors duration-150 ease-bench active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 ${
              activePreset === "v1"
                ? "bench-active-row bench-hairline-strong text-[#ededed]"
                : "bench-hairline bg-transparent text-[#a1a1a6] hover:bg-[#232325] hover:text-[#ededed]"
            }`}
          >
            Load Prompt v1
          </button>
          <button
            type="button"
            disabled={isStreaming}
            onClick={onLoadV2}
            className={`inline-flex h-8 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors duration-150 ease-bench active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 ${
              activePreset === "v2"
                ? "bench-active-row bench-hairline-strong text-[#ededed]"
                : "bench-hairline bg-[#232325]/60 text-[#ededed] hover:bg-[#232325]"
            }`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#4cc38a]" />
            Load Improved Prompt v2
          </button>
        </div>
      </div>

      <div className="mt-4">
        <label htmlFor="system-prompt-input" className="sr-only">
          System prompt
        </label>
        <textarea
          id="system-prompt-input"
          rows={7}
          value={promptText}
          disabled={isStreaming}
          onKeyDown={handleKeyDown}
          onChange={(e) => onPromptChange(e.target.value)}
          placeholder="Write system instructions for the model under test"
          className={`w-full resize-y rounded-lg border bg-[#141415] p-4 font-mono text-[13px] leading-6 text-[#ededed] placeholder:text-[#85858b] transition-colors duration-150 ease-bench focus:outline-none ${
            validationError
              ? "border-[#e5484d]/60 focus:border-[#e5484d]"
              : "bench-hairline focus:border-[#ededed]/25"
          } disabled:cursor-not-allowed disabled:opacity-60`}
        />
        {validationError && (
          <p className="mt-2 text-xs text-[#e5484d]">{validationError}</p>
        )}
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="run-label-input" className="block text-xs text-[#85858b]">
              Run label
            </label>
            <input
              id="run-label-input"
              type="text"
              value={runLabel}
              disabled={isStreaming}
              onChange={(e) => onRunLabelChange(e.target.value)}
              placeholder="Improved Prompt v2"
              className="h-9 w-full rounded-lg border bench-hairline-strong bg-[#232325] px-3 text-xs text-[#ededed] placeholder:text-[#85858b] transition-colors duration-150 ease-bench focus:border-[#ededed]/30 focus:outline-none disabled:opacity-50"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="model-select" className="block text-xs text-[#85858b]">
              Model
            </label>
            <select
              id="model-select"
              value={modelName}
              disabled={isStreaming}
              onChange={(e) => onModelChange(e.target.value)}
              className="h-9 w-full rounded-lg border bench-hairline-strong bg-[#232325] px-3 font-mono text-xs text-[#ededed] transition-colors duration-150 ease-bench focus:border-[#ededed]/30 focus:outline-none disabled:opacity-50"
            >
              {MODEL_OPTIONS.map((m) => (
                <option key={m} value={m} className="bg-[#19191b] text-[#ededed]">
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isStreaming ? (
            <button
              type="button"
              onClick={onCancelRun}
              className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-[#e5484d]/30 bg-[#e5484d]/10 px-4 text-xs font-medium text-[#e5484d] transition-colors duration-150 ease-bench hover:bg-[#e5484d]/20 active:scale-[0.98] sm:w-auto"
            >
              <Square className="h-4 w-4" strokeWidth={1.5} />
              Stop run
            </button>
          ) : (
            <button
              type="button"
              disabled={!isEngineReady}
              onClick={onRunEvaluation}
              className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-[#ededed] px-4 text-xs font-medium text-[#141415] shadow-[inset_0_1px_0_rgba(255,255,255,0.4)] transition-[background-color,transform] duration-150 ease-bench hover:bg-white active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
            >
              <Play className="h-4 w-4" strokeWidth={1.75} />
              <span>Run evaluation</span>
              <kbd className="hidden rounded border border-[#141415]/15 bg-[#141415]/10 px-1.5 py-0.5 font-mono text-[10px] leading-none text-[#141415]/70 sm:inline-block">
                ⌘↵
              </kbd>
            </button>
          )}
        </div>
      </div>

      {runError && (
        <div
          role="alert"
          className={`mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs ${
            runError.isRateLimit
              ? "border-[#e5a93c]/30 bg-[#e5a93c]/10 text-[#ededed]"
              : "border-[#e5484d]/30 bg-[#e5484d]/10 text-[#ededed]"
          }`}
        >
          <div className="flex items-center gap-2">
            <AlertCircle
              className={`h-4 w-4 shrink-0 ${
                runError.isRateLimit ? "text-[#e5a93c]" : "text-[#e5484d]"
              }`}
              strokeWidth={1.5}
            />
            <span className="text-[#ededed]">{runError.message}</span>
          </div>
          {runError.isRateLimit && !hasByokKey && (
            <button
              type="button"
              onClick={onOpenByok}
              className="inline-flex h-8 items-center gap-2 rounded-lg border bench-hairline-strong bg-[#232325] px-3 text-xs font-medium text-[#ededed] transition-colors duration-150 ease-bench hover:bg-[#2c2c2f]"
            >
              <KeyRound className="h-4 w-4 text-[#a1a1a6]" strokeWidth={1.5} />
              Add Gemini key
            </button>
          )}
        </div>
      )}
    </section>
  );
}
