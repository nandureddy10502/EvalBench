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
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="byok-drawer-title"
        className="animate-bench-enter flex h-full w-full max-w-md flex-col border-l bench-hairline bg-[#19191b]"
      >
        <div className="flex h-14 items-center justify-between border-b bench-hairline px-6">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#a1a1a6]" strokeWidth={1.5} />
            <h3 id="byok-drawer-title" className="text-sm font-medium text-[#ededed]">
              Gemini API key
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#85858b] transition-colors duration-150 ease-bench hover:bg-[#232325] hover:text-[#ededed] focus:outline-none focus-visible:ring-1 focus-visible:ring-[#ededed]/40"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          <div className="rounded-xl border bench-hairline bg-[#141415] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#a1a1a6]">Active key mode</span>
              <span className="inline-flex items-center gap-2 font-mono text-xs text-[#ededed]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    hasSavedKey ? "bg-[#4cc38a]" : "bg-[#85858b]"
                  }`}
                />
                {hasSavedKey ? "Custom key in memory" : "Hosted demo · 5 runs/hr"}
              </span>
            </div>
            <p className="mt-3 text-xs leading-5 text-[#a1a1a6]">
              Hosted runs are capped at 5 evaluations per hour per IP address. Paste a Google AI
              Studio key below to run without the hourly demo cap.
            </p>
          </div>

          <div className="space-y-2">
            <label htmlFor="byok-api-key" className="block text-xs font-medium text-[#a1a1a6]">
              Your Gemini API key
            </label>
            <div className="relative">
              <input
                id="byok-api-key"
                type={showKey ? "text" : "password"}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Paste Google AI Studio key"
                autoComplete="off"
                spellCheck={false}
                className="h-10 w-full rounded-lg border bench-hairline-strong bg-[#232325] pl-3 pr-10 font-mono text-xs text-[#ededed] placeholder:text-[#85858b] transition-colors duration-150 ease-bench focus:border-[#ededed]/30 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[#85858b] transition-colors duration-150 ease-bench hover:text-[#ededed]"
                aria-label={showKey ? "Hide API key" : "Show API key"}
              >
                {showKey ? (
                  <EyeOff className="h-4 w-4" strokeWidth={1.5} />
                ) : (
                  <Eye className="h-4 w-4" strokeWidth={1.5} />
                )}
              </button>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border bench-hairline bg-[#141415] p-4">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#a1a1a6]" strokeWidth={1.5} />
            <div className="space-y-1">
              <p className="text-xs font-medium text-[#ededed]">Memory-only storage</p>
              <p className="text-xs leading-5 text-[#a1a1a6]">
                Held strictly in React component state and forwarded via the{" "}
                <code className="rounded bg-[#232325] px-1.5 py-0.5 font-mono text-[11px] text-[#ededed]">
                  X-Gemini-Api-Key
                </code>{" "}
                header. Never written to localStorage, cookies, server logs, or PostgreSQL, and
                cleared automatically on reload.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t bench-hairline px-6 py-4">
          <button
            type="button"
            disabled={!hasSavedKey && !draft}
            onClick={() => {
              setDraft("");
              onSaveKey("");
            }}
            className="inline-flex h-9 items-center gap-2 rounded-lg border bench-hairline bg-transparent px-3 text-xs font-medium text-[#a1a1a6] transition-colors duration-150 ease-bench hover:bg-[#232325] hover:text-[#ededed] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 className="h-4 w-4" strokeWidth={1.5} />
            Clear key
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-lg border bench-hairline-strong bg-[#232325] px-4 text-xs font-medium text-[#ededed] transition-colors duration-150 ease-bench hover:bg-[#2c2c2f]"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => {
                onSaveKey(draft.trim());
                onClose();
              }}
              className="h-9 rounded-lg bg-[#ededed] px-4 text-xs font-medium text-[#141415] transition-[background-color,transform] duration-150 ease-bench hover:bg-white active:scale-[0.98]"
            >
              Apply key
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
