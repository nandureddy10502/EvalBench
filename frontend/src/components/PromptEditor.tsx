import { AlertTriangle, KeyRound, Play, Plus, RotateCcw, Sparkles, Square } from "lucide-react";

const MODEL_OPTIONS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-flash-latest",
  "gemini-flash-lite-latest",
];

interface PromptEditorProps {
  suiteDescription: string;
  promptText: string;
  onPromptChange: (value: string) => void;
  runLabel: string;
  onRunLabelChange: (value: string) => void;
  modelName: string;
  onModelChange: (value: string) => void;
  onLoadV1: () => void;
  onLoadV2: () => void;
  onOpenAddCase: () => void;
  onRunEvaluation: () => void;
  onCancelRun: () => void;
  isStreaming: boolean;
  isEngineReady: boolean;
  validationError: string | null;
  runError: { message: string; isRateLimit: boolean } | null;
  onOpenByok: () => void;
  hasByokKey: boolean;
  testCaseCount: number;
}

export function PromptEditor({
  suiteDescription,
  promptText,
  onPromptChange,
  runLabel,
  onRunLabelChange,
  modelName,
  onModelChange,
  onLoadV1,
  onLoadV2,
  onOpenAddCase,
  onRunEvaluation,
  onCancelRun,
  isStreaming,
  isEngineReady,
  validationError,
  runError,
  onOpenByok,
  hasByokKey,
  testCaseCount,
}: PromptEditorProps) {
  return (
    <section className="rounded-lg border border-zinc-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-zinc-950">Prompt Workbench</h2>
          <p className="mt-0.5 text-xs text-zinc-500">{suiteDescription}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isStreaming}
            onClick={onLoadV1}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5 text-zinc-500" />
            Load Prompt v1
          </button>
          <button
            type="button"
            disabled={isStreaming}
            onClick={onLoadV2}
            className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
            Load Improved Prompt v2
          </button>
          <button
            type="button"
            disabled={isStreaming}
            onClick={onOpenAddCase}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5 text-zinc-500" />
            Add Test Case
          </button>
        </div>
      </div>

      <div className="p-4">
        <div className="mb-1.5 flex items-center justify-between">
          <label
            htmlFor="system-prompt-input"
            className="text-xs font-medium text-zinc-700"
          >
            System Prompt Under Test
          </label>
          <span className="font-mono text-[11px] text-zinc-400">
            {promptText.length} chars · {testCaseCount} test cases
          </span>
        </div>

        <textarea
          id="system-prompt-input"
          rows={7}
          value={promptText}
          disabled={isStreaming}
          onChange={(e) => onPromptChange(e.target.value)}
          placeholder="Enter your system prompt instructions..."
          className={`w-full resize-y rounded-md border bg-zinc-50/70 p-3 font-mono text-[13px] leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus:bg-white focus:outline-none focus:ring-2 ${
            validationError
              ? "border-red-300 focus:border-red-400 focus:ring-red-100"
              : "border-zinc-200 focus:border-zinc-400 focus:ring-zinc-100"
          } disabled:cursor-not-allowed disabled:opacity-60`}
        />

        {validationError && (
          <p className="mt-1.5 text-xs font-medium text-red-600">{validationError}</p>
        )}

        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="run-label-input"
                className="mb-1 block text-xs font-medium text-zinc-700"
              >
                Run Label
              </label>
              <input
                id="run-label-input"
                type="text"
                value={runLabel}
                disabled={isStreaming}
                onChange={(e) => onRunLabelChange(e.target.value)}
                placeholder="e.g., Improved Prompt v2"
                className="w-full rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-100 disabled:opacity-60"
              />
            </div>

            <div>
              <label
                htmlFor="model-select"
                className="mb-1 block text-xs font-medium text-zinc-700"
              >
                Gemini Model
              </label>
              <select
                id="model-select"
                value={modelName}
                disabled={isStreaming}
                onChange={(e) => onModelChange(e.target.value)}
                className="w-full rounded-md border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs text-zinc-900 focus:border-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-100 disabled:opacity-60"
              >
                {MODEL_OPTIONS.map((m) => (
                  <option key={m} value={m}>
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
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 sm:w-auto"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop Run
              </button>
            ) : (
              <button
                type="button"
                disabled={!isEngineReady}
                onClick={onRunEvaluation}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-zinc-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Run Evaluation
              </button>
            )}
          </div>
        </div>

        {runError && (
          <div
            role="alert"
            className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2.5 text-xs ${
              runError.isRateLimit
                ? "border-amber-200 bg-amber-50 text-amber-900"
                : "border-red-200 bg-red-50 text-red-800"
            }`}
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{runError.message}</span>
            </div>
            {runError.isRateLimit && !hasByokKey && (
              <button
                type="button"
                onClick={onOpenByok}
                className="inline-flex items-center gap-1 rounded border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium text-amber-900 transition hover:bg-amber-100"
              >
                <KeyRound className="h-3 w-3" />
                Use Own Gemini Key
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
