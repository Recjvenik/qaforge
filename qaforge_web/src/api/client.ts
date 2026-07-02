import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
});

// ── Types ──────────────────────────────────────────────────────────────────

export interface Project {
  id: string;
  name: string;
  description: string;
  jira_project_key: string;
  repo_url: string;
  environments: Environment[];
  credential_sets: CredentialSet[];
  created_at: string;
  updated_at: string;
}

export interface Environment {
  id: string;
  project: string;
  name: string;
  base_api_url: string;
  base_app_url: string;
  created_at: string;
}

export interface CredentialSet {
  id: string;
  project: string;
  name: string;
  credential_keys: string[];
  allowed_environment_ids: string[];
  created_at: string;
  updated_at: string;
}

export interface RequiredTestData {
  key: string;
  type: 'string' | 'secret' | 'enum';
  options?: string[];
  secret?: boolean;
  description?: string;
}

export interface Step {
  action: string;
  target?: string;
  value?: string;
  params?: Record<string, string>;
  type?: string;
  ms?: number;
  method?: string;
  endpoint?: string;
  body?: Record<string, unknown>;
  expected_status?: number;
}

export interface ApiAssertion {
  endpoint: string;
  method: string;
  expected_status: number;
  expected_body_contains?: Record<string, unknown>;
}

export interface TestCaseVersion {
  id: string;
  version: number;
  title: string;
  steps: Step[];
  api_assertions: ApiAssertion[];
  required_test_data: RequiredTestData[];
  preconditions: string[];
  saved_at: string;
}

export interface TestCase {
  id: string;
  project: string;
  title: string;
  source: { type: string; ref: string };
  source_display: string;
  type: 'api' | 'ui' | 'e2e';
  priority: 'high' | 'medium' | 'low';
  preconditions: string[];
  required_test_data: RequiredTestData[];
  steps: Step[];
  api_assertions: ApiAssertion[];
  status: 'draft' | 'approved' | 'archived';
  version: number;
  generation_job: string | null;
  versions: TestCaseVersion[];
  created_at: string;
  updated_at: string;
}

export interface GenerationJob {
  id: string;
  project: string;
  source_type: 'jira' | 'diff';
  source_ref: string;
  status: 'pending' | 'running' | 'done' | 'failed';
  model_version: string;
  output_case_ids: string[];
  generated_case_count: number;
  error: string;
  created_at: string;
  updated_at: string;
}

export interface TestRunResult {
  id: string;
  test_run: string;
  test_case: string;
  test_case_title: string;
  test_case_type: string;
  status: 'pending' | 'running' | 'passed' | 'failed' | 'error' | 'skipped';
  duration_ms: number | null;
  artifact_paths: string[];
  logs: string;
  error_message: string;
  self_heal_suggestions: unknown[];
  created_at: string;
  updated_at: string;
}

export interface TestRun {
  id: string;
  project: string;
  environment: string;
  environment_name?: string;
  environment_detail?: Environment;
  credential_set: string | null;
  triggered_by: string;
  status: 'pending' | 'running' | 'passed' | 'failed' | 'error';
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  pass_count: number;
  fail_count: number;
  total_count: number;
  results: TestRunResult[];
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

// ── Project endpoints ──────────────────────────────────────────────────────

export const projectsApi = {
  list: () => api.get<PaginatedResponse<Project>>('/projects/').then(r => r.data),
  get: (id: string) => api.get<Project>(`/projects/${id}/`).then(r => r.data),
  create: (data: Partial<Project>) => api.post<Project>('/projects/', data).then(r => r.data),
  update: (id: string, data: Partial<Project>) => api.patch<Project>(`/projects/${id}/`, data).then(r => r.data),
  delete: (id: string) => api.delete(`/projects/${id}/`),
};

export const environmentsApi = {
  list: (projectId?: string) =>
    api.get<PaginatedResponse<Environment>>('/environments/', { params: { project: projectId } }).then(r => r.data),
  create: (data: Partial<Environment>) => api.post<Environment>('/environments/', data).then(r => r.data),
  update: (id: string, data: Partial<Environment>) => api.patch<Environment>(`/environments/${id}/`, data).then(r => r.data),
  delete: (id: string) => api.delete(`/environments/${id}/`),
};

export const credentialSetsApi = {
  list: (projectId?: string) =>
    api.get<PaginatedResponse<CredentialSet>>('/credential-sets/', { params: { project: projectId } }).then(r => r.data),
  create: (data: { project: string; name: string; credentials: Record<string, string>; allowed_environment_ids?: string[] }) =>
    api.post<CredentialSet>('/credential-sets/', data).then(r => r.data),
  update: (id: string, data: Partial<CredentialSet & { credentials: Record<string, string> }>) =>
    api.patch<CredentialSet>(`/credential-sets/${id}/`, data).then(r => r.data),
  delete: (id: string) => api.delete(`/credential-sets/${id}/`),
};

// ── Test case endpoints ────────────────────────────────────────────────────

export const testCasesApi = {
  list: (params?: { project?: string; status?: string; type?: string }) =>
    api.get<PaginatedResponse<TestCase>>('/test-cases/', { params }).then(r => r.data),
  get: (id: string) => api.get<TestCase>(`/test-cases/${id}/`).then(r => r.data),
  create: (data: Partial<TestCase>) => api.post<TestCase>('/test-cases/', data).then(r => r.data),
  update: (id: string, data: Partial<TestCase>) => api.patch<TestCase>(`/test-cases/${id}/`, data).then(r => r.data),
  approve: (id: string) => api.post<TestCase>(`/test-cases/${id}/approve/`).then(r => r.data),
  archive: (id: string) => api.post<TestCase>(`/test-cases/${id}/archive/`).then(r => r.data),
  delete: (id: string) => api.delete(`/test-cases/${id}/`),
};

// ── Generation endpoints ───────────────────────────────────────────────────

export const generationApi = {
  fromJira: (projectId: string, issueKey: string, codeFilePath?: string, codeContext?: string) =>
    api.post<GenerationJob>('/generation/from-jira/', {
      project: projectId,
      issue_key: issueKey,
      code_file_path: codeFilePath,
      code_context: codeContext
    }).then(r => r.data),
  fromDiff: (projectId: string, prUrl: string) =>
    api.post<GenerationJob>('/generation/from-diff/', { project: projectId, pr_url: prUrl }).then(r => r.data),
  getJob: (id: string) => api.get<GenerationJob>(`/generation-jobs/${id}/`).then(r => r.data),
  listJobs: (projectId?: string) =>
    api.get<PaginatedResponse<GenerationJob>>('/generation-jobs/', { params: { project: projectId } }).then(r => r.data),
};

// ── Runs endpoints ─────────────────────────────────────────────────────────

export const runsApi = {
  list: (params?: { project?: string; status?: string }) =>
    api.get<PaginatedResponse<TestRun>>('/runs/', { params }).then(r => r.data),
  get: (id: string) => api.get<TestRun>(`/runs/${id}/`).then(r => r.data),
  create: (data: {
    project: string;
    environment: string;
    credential_set?: string;
    test_case_ids: string[];
    inline_credentials?: Record<string, string>;
    triggered_by?: string;
  }) => api.post<TestRun>('/runs/', data).then(r => r.data),
  execute: (id: string) => api.post<{ detail: string; run_id: string }>(`/runs/${id}/execute/`).then(r => r.data),
  poll: (id: string) => api.get<{
    id: string; status: string; pass_count: number; fail_count: number;
    total_count: number; started_at: string | null; finished_at: string | null;
  }>(`/runs/${id}/status_poll/`).then(r => r.data),
};

export default api;
