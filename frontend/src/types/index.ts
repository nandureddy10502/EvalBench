export interface AssertionsConfig {
  require_json: boolean;
  required_keys: string[];
  must_match_regex: string[];
  must_not_match_regex: string[];
  max_latency_ms: number;
}

export interface TestCaseCreatePayload {
  name: string;
  input_text: string;
  assertions_json: AssertionsConfig;
  rubric: string;
}

export interface TestCase {
  id: string;
  suite_id: string;
  name: string;
  input_text: string;
  assertions_json: AssertionsConfig;
  rubric: string;
  created_at: string;
}

export interface EvalRunSummary {
  id: string;
  suite_id: string;
  label: string;
  prompt_text: string;
  model_name: string;
  pass_rate: number;
  avg_latency_ms: number;
  total_cases: number;
  passed_cases: number;
  status: string;
  created_at: string;
}

export interface SuiteSummary {
  id: string;
  name: string;
  description: string;
  created_at: string;
  test_case_count: number;
  latest_pass_rate: number | null;
  latest_run_id: string | null;
  latest_run_label: string | null;
}

export interface SuiteDetail {
  id: string;
  name: string;
  description: string;
  default_prompt_v1: string;
  improved_prompt_v2: string;
  created_at: string;
  test_cases: TestCase[];
  runs: EvalRunSummary[];
}

export interface EvalResultItem {
  id?: string;
  run_id?: string;
  case_id: string;
  case_name: string;
  output_text: string;
  deterministic_passed: boolean;
  assertion_errors: string[];
  judge_score: number;
  judge_reason: string;
  passed: boolean;
  latency_ms: number;
}

export interface EvalRunDetail extends EvalRunSummary {
  results: EvalResultItem[];
}

export interface HealthResponse {
  status: string;
  db: string;
}

export interface RunStreamPayload {
  suite_id: string;
  prompt_text: string;
  label: string;
  model_name?: string;
}

export interface SseRunStartedEvent {
  run_id: string;
  total_cases: number;
}

export interface SseRunCompletedEvent {
  run_id: string;
  passed_cases: number;
  total_cases: number;
  pass_rate: number;
  avg_latency_ms: number;
}

export type DiffStatus = "FIXED" | "REGRESSION" | "PASS" | "FAIL";

export interface CompareCaseSnapshot {
  output_text: string;
  deterministic_passed: boolean;
  assertion_errors: string[];
  judge_score: number;
  judge_reason: string;
  passed: boolean;
  latency_ms: number;
}

export interface CompareCaseDiff {
  case_id: string;
  case_name: string;
  diff_status: DiffStatus;
  latency_delta_ms: number | null;
  baseline: CompareCaseSnapshot | null;
  candidate: CompareCaseSnapshot | null;
}

export interface CompareSummaryCounts {
  fixed: number;
  regressions: number;
  passed: number;
  failed: number;
}

export interface RunComparisonResponse {
  baseline_run: EvalRunSummary;
  candidate_run: EvalRunSummary;
  pass_rate_delta: number;
  avg_latency_delta_ms: number;
  summary: CompareSummaryCounts;
  cases: CompareCaseDiff[];
}
