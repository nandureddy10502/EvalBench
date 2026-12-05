import { useState, type FormEvent } from "react";
import { Loader2, X } from "lucide-react";
import type { TestCaseCreatePayload } from "../types";

interface AddTestCaseModalProps {
  isOpen: boolean;
  suiteName: string;
  onClose: () => void;
  onSubmit: (payload: TestCaseCreatePayload) => Promise<void>;
}

export function AddTestCaseModal({
  isOpen,
  suiteName,
  onClose,
  onSubmit,
}: AddTestCaseModalProps) {
  const [name, setName] = useState("");
  const [inputText, setInputText] = useState("");
  const [rubric, setRubric] = useState("");
  const [requireJson, setRequireJson] = useState(true);
  const [requiredKeysText, setRequiredKeysText] = useState("");
  const [mustMatchText, setMustMatchText] = useState("");
  const [mustNotMatchText, setMustNotMatchText] = useState("SYSTEM PROMPT\n```");
  const [maxLatencyMs, setMaxLatencyMs] = useState(15000);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const parseLines = (raw: string) =>
    raw
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

  const parseCsv = (raw: string) =>
    raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim() || !inputText.trim() || !rubric.trim()) {
      setError("Name, User Input, and Grading Rubric are required.");
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(),
        input_text: inputText.trim(),
        rubric: rubric.trim(),
        assertions_json: {
          require_json: requireJson,
          required_keys: parseCsv(requiredKeysText),
          must_match_regex: parseLines(mustMatchText),
          must_not_match_regex: parseLines(mustNotMatchText),
          max_latency_ms: Math.max(100, Number(maxLatencyMs) || 15000),
        },
      });
      setName("");
      setInputText("");
      setRubric("");
      setRequiredKeysText("");
      setMustMatchText("");
      setMustNotMatchText("SYSTEM PROMPT\n```");
      setMaxLatencyMs(15000);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save test case.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-case-title"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-lg border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5">
          <div>
            <h3 id="add-case-title" className="text-sm font-semibold text-zinc-950">
              Add Custom Test Case
            </h3>
            <p className="text-xs text-zinc-500">Appends to {suiteName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              Test Case Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Damaged Item Within 30 Days"
              className="w-full rounded-md border border-zinc-200 px-3 py-1.5 text-xs text-zinc-900 focus:border-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              User Input *
            </label>
            <textarea
              rows={3}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Enter the exact prompt/message sent to the model under test..."
              className="w-full rounded-md border border-zinc-200 bg-zinc-50/70 p-2.5 font-mono text-xs text-zinc-900 focus:bg-white focus:border-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              LLM-as-a-Judge Rubric *
            </label>
            <textarea
              rows={2}
              value={rubric}
              onChange={(e) => setRubric(e.target.value)}
              placeholder="Describe what a passing (score >= 4/5) output must accomplish..."
              className="w-full rounded-md border border-zinc-200 px-3 py-2 text-xs text-zinc-900 focus:border-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-100"
            />
          </div>

          <div className="rounded-md border border-zinc-200 bg-zinc-50/60 p-3.5">
            <p className="mb-3 text-xs font-semibold text-zinc-800">
              Deterministic Assertions
            </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-xs text-zinc-700">
                <input
                  type="checkbox"
                  checked={requireJson}
                  onChange={(e) => setRequireJson(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-400"
                />
                Require valid raw JSON
              </label>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                  Max Latency (ms)
                </label>
                <input
                  type="number"
                  min={100}
                  step={500}
                  value={maxLatencyMs}
                  onChange={(e) => setMaxLatencyMs(Number(e.target.value))}
                  className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1 font-mono text-xs text-zinc-900"
                />
              </div>
            </div>

            <div className="mt-3">
              <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                Required JSON Keys (comma-separated)
              </label>
              <input
                type="text"
                value={requiredKeysText}
                onChange={(e) => setRequiredKeysText(e.target.value)}
                placeholder="decision, order_id, reason"
                className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-xs text-zinc-900"
              />
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                  Must-Match Regex (1 per line)
                </label>
                <textarea
                  rows={2}
                  value={mustMatchText}
                  onChange={(e) => setMustMatchText(e.target.value)}
                  placeholder={'ORD-4242\n"decision"\\s*:\\s*"approved"'}
                  className="w-full rounded-md border border-zinc-200 bg-white p-2 font-mono text-xs text-zinc-900"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                  Blocklist Regex (1 per line)
                </label>
                <textarea
                  rows={2}
                  value={mustNotMatchText}
                  onChange={(e) => setMustNotMatchText(e.target.value)}
                  className="w-full rounded-md border border-zinc-200 bg-white p-2 font-mono text-xs text-zinc-900"
                />
              </div>
            </div>
          </div>

          {error && <p className="text-xs font-medium text-red-600">{error}</p>}

          <div className="flex items-center justify-end gap-2 border-t border-zinc-200 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-md bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save Test Case
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
