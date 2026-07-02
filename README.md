# QAForge — AI-Driven QA Automation Platform

An internal QA automation platform that generates test cases from Jira tickets via Claude AI, lets a human review and edit them, collects runtime test data through a dynamic form, and executes those cases as real API tests (pytest + httpx) and browser tests (Playwright TypeScript).

---

## Project Structure

```
automate/
├── qaforge_api/          # Django 5 + DRF backend
│   ├── qaforge_api/      # Project settings, urls, celery
│   ├── projects/         # Project, Environment, CredentialSet
│   ├── testcases/        # TestCase, TestCaseVersion, GenerationJob
│   ├── runs/             # TestRun, TestRunResult
│   ├── generation/       # Claude + Jira integration + Celery tasks
│   ├── execution/        # DSL compiler + subprocess runner + Celery tasks
│   ├── core/             # Encryption utilities
│   ├── artifacts/        # Local artifact storage (screenshots, logs, scripts)
│   ├── manage.py
│   └── .env
│
└── qaforge_web/          # React + TypeScript dashboard (Vite)
    └── src/
        ├── api/client.ts # Typed API client
        ├── components/   # Sidebar, DynamicDataForm, StepEditor, StatusBadge
        └── pages/        # Projects, TestCases, RunMonitor, etc.
```

---

## Quick Start

### 1. Backend

```bash
cd automate

# Activate virtualenv (already created)
source venv/bin/activate

cd qaforge_api

# Fill in your keys
nano .env          # Add ANTHROPIC_API_KEY, JIRA_* if you have them

# Apply migrations
python manage.py migrate

# Create admin user (optional)
python manage.py createsuperuser

# Start Django
python manage.py runserver
```

### 2. Frontend

```bash
cd qaforge_web
npm run dev
```

Open http://localhost:5173

---

## Configuration (`.env`)

| Variable | Description | Required? |
|---|---|---|
| `SECRET_KEY` | Django secret key | ✅ |
| `SECRET_ENCRYPTION_KEY` | Fernet key for credential encryption (pre-generated) | ✅ |
| `ANTHROPIC_API_KEY` | Your Anthropic API key (`sk-ant-...`) | For AI generation |
| `JIRA_BASE_URL` | e.g. `https://yourco.atlassian.net` | For Jira generation |
| `JIRA_USER_EMAIL` | Your Jira email | For Jira generation |
| `JIRA_API_TOKEN` | Jira API token from Settings → Security | For Jira generation |
| `CELERY_TASK_ALWAYS_EAGER` | `True` = run tasks synchronously (no Redis needed) | Default: `True` |
| `CELERY_BROKER_URL` | Redis URL (if using real Celery) | Optional |
| `ARTIFACT_STORAGE_ROOT` | Local path for screenshots/logs | Default: `./artifacts` |

---

## Using QAForge

### Workflow

1. **Create a Project** — go to Projects → New Project, add environments (local/staging)
2. **Generate test cases** — click "Generate from Jira" in Test Cases, enter a ticket key
3. **Review & Approve** — Claude's draft appears; open each case, edit steps, click Approve
4. **Run tests** — go to Test Runs → New Run, select approved cases, enter credentials, Execute
5. **View results** — Run Detail page shows per-test pass/fail, logs, artifacts

### Async Execution

- **With Redis** (real Celery): `CELERY_TASK_ALWAYS_EAGER=False`, run `celery -A qaforge_api worker -l info` in a separate terminal
- **Without Redis** (dev mode): `CELERY_TASK_ALWAYS_EAGER=True` — tasks run inline (API call blocks until done)

### Playwright (UI tests)

To run UI/e2e tests, Node.js and Playwright must be installed on the same machine as the worker:
```bash
npm install -g playwright
playwright install chromium
```

---

## API Endpoints

| Method | Path | Description |
|---|---|---|
| GET/POST | `/api/projects/` | CRUD projects |
| GET/POST | `/api/environments/` | CRUD environments |
| GET/POST | `/api/credential-sets/` | CRUD encrypted credential sets |
| GET/POST | `/api/test-cases/` | CRUD test cases |
| POST | `/api/test-cases/{id}/approve/` | Approve a test case |
| POST | `/api/generation/from-jira/` | Trigger Jira-based generation |
| GET | `/api/generation-jobs/{id}/` | Poll generation job status |
| GET/POST | `/api/runs/` | List/create runs |
| POST | `/api/runs/{id}/execute/` | Execute a run |
| GET | `/api/runs/{id}/status_poll/` | Lightweight run status poll |
| GET | `/api/artifacts/{run_id}/{filename}` | Download an artifact |

---

## Security Notes

- Credential values are **never stored in plaintext** — Fernet-encrypted at rest
- Secrets are injected as environment variables into test subprocesses — never written to disk
- Log output is scrubbed for secret values before storage
- Never run against production — use `local` or `staging` environments only

---

## Phase Roadmap

| Phase | Status | Features |
|---|---|---|
| Phase 1 | ✅ **Built** | Jira generation, review UI, execution engine, dashboard |
| Phase 2 | 🔜 Planned | Code-diff generation, Jira write-back, CI trigger |
| Phase 3 | 🔜 Planned | Self-healing locators, flaky test detection, RBAC |
