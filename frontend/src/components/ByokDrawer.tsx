import { useEffect, useState } from "react";
import { Eye, EyeOff, KeyRound, ShieldCheck, Trash2, X } from "lucide-react";

interface ByokDrawerProps {
  isOpen: boolean;
  apiKey: string;
  onSaveKey: (key: string) => void;
  onClose: () => void;
}

export function ByokDrawer({ isOpen, apiKey, onSaveKey, onClose }: ByokDrawerProps) {
  const [draft, setDraft] = useState(apiKey);
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDraft(apiKey);
      setShowKey(false);
    }
  }, [isOpen, apiKey]);

  if (!isOpen) return null;

  const hasSavedKey = apiKey.trim().length > 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-zinc-950/35 backdrop-blur-[1px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="byok-drawer-title"
        className="flex h-full w-full max-w-md flex-col border-l border-zinc-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-zinc-700" />
            <h3 id="byok-drawer-title" className="text-sm font-semibold text-zinc-950">
              API Key Settings (BYOK)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700"
            aria-label="Close drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          <div className="rounded-md border border-zinc-200 bg-zinc-50 p-3.5 text-xs text-zinc-700">
            <div className="flex items-center justify-between">
              <span className="font-medium text-zinc-900">Active Key Mode</span>
              {hasSavedKey ? (
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-800">
                  BYOK Active
                </span>
              ) : (
                <span className="rounded-full border border-zinc-200 bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-600">
                  Hosted Demo (5/hr)
                </span>
              )}
            </div>
            <p className="mt-2 leading-relaxed text-zinc-600">
              By default, EvalBench runs using the hosted Gemini key (rate-limited to 5 runs/hour
              per IP). Supply your own Google AI Studio key to bypass the hourly demo limit.
            </p>
          </div>

          <div>
            <label
              htmlFor="byok-api-key"
              className="mb-1.5 block text-xs font-medium text-zinc-800"
            >
              Gemini API Key
            </label>
            <div className="relative">
              <input
                id="byok-api-key"
                type={showKey ? "text" : "password"}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="AIza... or Google AI Studio key"
                autoComplete="off"
                spellCheck={false}
                className="w-full rounded-md border border-zinc-200 bg-white py-2 pl-3 pr-9 font-mono text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-100"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
                aria-label={showKey ? "Hide API key" : "Show API key"}
              >
                {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-md border border-emerald-200/80 bg-emerald-50/50 p-3 text-xs text-emerald-900">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <div className="space-y-1">
              <p className="font-medium">Memory-Only Key Handling</p>
              <p className="leading-relaxed text-emerald-800/90">
                Your key is stored strictly in React component memory and sent via the{" "}
                <code className="rounded bg-emerald-100/80 px-1 py-0.5 font-mono text-[11px]">
                  X-Gemini-Api-Key
                </code>{" "}
                request header. It is never saved to <code className="font-mono">localStorage</code>,
                cookies, logs, or PostgreSQL, and clears automatically on page reload.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-zinc-200 px-5 py-3.5">
          <button
            type="button"
            disabled={!hasSavedKey && !draft}
            onClick={() => {
              setDraft("");
              onSaveKey("");
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Key
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => {
                onSaveKey(draft.trim());
                onClose();
              }}
              className="rounded-md bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
            >
              Apply in Memory
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
