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
      setError("Name, user input, and grading rubric are required");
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
      setError(err instanceof Error ? err.message : "Failed to save test case");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-case-title"
    >
      <div className="animate-bench-enter max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border bench-hairline bg-[#19191b]">
        <div className="flex items-center justify-between border-b bench-hairline px-6 py-4">
          <div>
            <h3 id="add-case-title" className="text-sm font-medium text-[#ededed]">
              Add test case
            </h3>
            <p className="mt-1 text-xs text-[#85858b]">{suiteName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#85858b] transition-colors duration-150 ease-bench hover:bg-[#232325] hover:text-[#ededed]"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div className="space-y-2">
            <label className="block text-xs font-medium text-[#a1a1a6]">Case name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Damaged item within 30 days"
              className="h-9 w-full rounded-lg border bench-hairline-strong bg-[#232325] px-3 text-xs text-[#ededed] placeholder:text-[#85858b] focus:border-[#ededed]/30 focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-[#a1a1a6]">User input</label>
            <textarea
              rows={3}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Exact user message sent to the prompt under test"
              className="w-full rounded-lg border bench-hairline-strong bg-[#232325] p-3 font-mono text-xs leading-5 text-[#ededed] placeholder:text-[#85858b] focus:border-[#ededed]/30 focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-[#a1a1a6]">
              Judge grading rubric
            </label>
            <textarea
              rows={2}
              value={rubric}
              onChange={(e) => setRubric(e.target.value)}
              placeholder="Criteria for a passing score (4 or 5 out of 5)"
              className="w-full rounded-lg border bench-hairline-strong bg-[#232325] p-3 text-xs leading-5 text-[#ededed] placeholder:text-[#85858b] focus:border-[#ededed]/30 focus:outline-none"
            />
          </div>

          <div className="space-y-4 rounded-xl border bench-hairline bg-[#141415] p-4">
            <p className="text-xs font-medium text-[#ededed]">Deterministic assertions</p>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="flex h-9 items-center gap-2 text-xs text-[#a1a1a6]">
                <input
                  type="checkbox"
                  checked={requireJson}
                  onChange={(e) => setRequireJson(e.target.checked)}
                  className="h-4 w-4 rounded border-[#85858b] bg-[#232325] accent-[#ededed]"
                />
                Require valid raw JSON
              </label>

              <div className="space-y-1">
                <label className="block text-xs text-[#85858b]">Max latency (ms)</label>
                <input
                  type="number"
                  min={100}
                  step={500}
                  value={maxLatencyMs}
                  onChange={(e) => setMaxLatencyMs(Number(e.target.value))}
                  className="h-9 w-full rounded-lg border bench-hairline-strong bg-[#232325] px-3 font-mono text-xs tabular-nums text-[#ededed] focus:border-[#ededed]/30 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs text-[#85858b]">
                Required JSON keys (comma-separated)
              </label>
              <input
                type="text"
                value={requiredKeysText}
                onChange={(e) => setRequiredKeysText(e.target.value)}
                placeholder="decision, order_id, reason"
                className="h-9 w-full rounded-lg border bench-hairline-strong bg-[#232325] px-3 font-mono text-xs text-[#ededed] placeholder:text-[#85858b] focus:border-[#ededed]/30 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="block text-xs text-[#85858b]">
                  Must-match regex (one per line)
                </label>
                <textarea
                  rows={2}
                  value={mustMatchText}
                  onChange={(e) => setMustMatchText(e.target.value)}
                  placeholder={'ORD-4242\n"decision"\\s*:\\s*"approved"'}
                  className="w-full rounded-lg border bench-hairline-strong bg-[#232325] p-2 font-mono text-xs text-[#ededed] placeholder:text-[#85858b] focus:border-[#ededed]/30 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs text-[#85858b]">
                  Blocklist regex (one per line)
                </label>
                <textarea
                  rows={2}
                  value={mustNotMatchText}
                  onChange={(e) => setMustNotMatchText(e.target.value)}
                  className="w-full rounded-lg border bench-hairline-strong bg-[#232325] p-2 font-mono text-xs text-[#ededed] focus:border-[#ededed]/30 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {error && <p className="text-xs text-[#e5484d]">{error}</p>}

          <div className="flex items-center justify-end gap-2 border-t bench-hairline pt-4">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-lg border bench-hairline-strong bg-[#232325] px-4 text-xs font-medium text-[#ededed] transition-colors duration-150 ease-bench hover:bg-[#2c2c2f]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#ededed] px-4 text-xs font-medium text-[#141415] transition-[background-color,transform] duration-150 ease-bench hover:bg-white active:scale-[0.98] disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />}
              Save case
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
