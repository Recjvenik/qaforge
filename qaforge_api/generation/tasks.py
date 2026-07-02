"""Celery tasks for the generation app."""
import logging
from celery import shared_task

logger = logging.getLogger(__name__)


@shared_task(bind=True, max_retries=2, default_retry_delay=5)
def generate_from_jira(self, job_id: str, code_file_path: str = '', code_context: str = ''):
    """
    Celery task: fetch Jira ticket → inspect live pages → call LLM → save draft TestCases.

    Pipeline:
      1. Fetch Jira issue data
      2. Extract URLs mentioned in the issue
      3. Run PageInspector to crawl real DOM schema for those URLs  ← NEW
      4. Inject DOM schema into LLM prompt                          ← NEW
      5. Generate test cases with real selectors
      6. Persist as draft TestCases
    """
    from testcases.models import GenerationJob, TestCase
    from generation.jira_client import JiraClient, JiraClientError
    from generation.llm_client import get_llm_client, LLMClientError
    from generation.page_inspector import PageInspector, extract_urls_from_jira, format_schema_for_prompt
    from django.conf import settings as dj_settings

    try:
        job = GenerationJob.objects.get(id=job_id)
    except GenerationJob.DoesNotExist:
        logger.error(f"GenerationJob {job_id} not found")
        return

    job.status = GenerationJob.STATUS_RUNNING
    job.save(update_fields=['status', 'updated_at'])

    try:
        # ── 1. Fetch Jira issue ────────────────────────────────────────────────
        logger.info(f"[job:{job_id}] Fetching Jira issue {job.source_ref}")
        jira = JiraClient()
        issue_data = jira.fetch_issue(job.source_ref)

        # ── 2. Inspect live pages (Page-Aware Generation) ──────────────────────
        page_schema_text = ''
        try:
            # Get app URL + credentials from project environment or settings
            env = job.project.environments.first()
            base_url = (
                (env.base_app_url if env else None)
                or getattr(dj_settings, 'APP_BASE_URL', '')
                or getattr(dj_settings, 'BASE_APP_URL', '')
            )
            username = getattr(dj_settings, 'CMS_USERNAME', '') or getattr(dj_settings, 'ADMIN_USERNAME', '')
            password = getattr(dj_settings, 'CMS_PASSWORD', '') or getattr(dj_settings, 'ADMIN_PASSWORD', '')

            # Resolve credentials from CredentialSet matching this environment
            if env:
                creds_set = job.project.credential_sets.filter(allowed_environments=env).first()
                if creds_set:
                    creds = creds_set.get_credentials() or {}
                    username = creds.get('username', '') or creds.get('email', '') or username
                    password = creds.get('password', '') or password

            if base_url and username and password:
                # Extract page paths mentioned in the Jira issue
                ui_paths = extract_urls_from_jira(issue_data)
                logger.info(f"[job:{job_id}] Inspecting {len(ui_paths)} pages: {ui_paths}")

                if ui_paths:
                    inspector = PageInspector(
                        base_url=base_url,
                        username=username,
                        password=password,
                    )
                    schemas = inspector.inspect_multiple(ui_paths)
                    page_schema_text = format_schema_for_prompt(schemas)
                    logger.info(f"[job:{job_id}] Page schema extracted ({len(page_schema_text)} chars)")
                else:
                    logger.info(f"[job:{job_id}] No UI paths found in Jira issue — skipping page inspection")
            else:
                logger.info(
                    f"[job:{job_id}] Page inspection skipped: "
                    f"base_url={'set' if base_url else 'missing'}, "
                    f"credentials={'set' if (username and password) else 'missing'}"
                )
        except Exception as inspect_exc:
            # Page inspection is best-effort — never block test generation
            logger.warning(f"[job:{job_id}] Page inspection failed (non-fatal): {inspect_exc}")

        # ── 3. Load optional codebase code context ─────────────────────────────
        code_content = ''
        if code_file_path:
            import os
            from pathlib import Path
            resolved_path = Path(code_file_path)
            if not resolved_path.is_absolute():
                resolved_path = Path(dj_settings.BASE_DIR) / code_file_path

            if resolved_path.exists() and resolved_path.is_file():
                try:
                    code_content = resolved_path.read_text(encoding='utf-8')
                    logger.info(f"[job:{job_id}] Loaded code file: {resolved_path}")
                except Exception as file_exc:
                    logger.warning(f"[job:{job_id}] Failed to read code file {resolved_path}: {file_exc}")
            else:
                logger.warning(f"[job:{job_id}] Code file path does not exist or is not a file: {resolved_path}")

        if code_context:
            code_content = f"{code_content}\n\nManual Code/Function Context:\n{code_context}".strip()

        # ── 4. Generate test cases via LLM with real DOM schema ────────────────
        provider_name = getattr(dj_settings, 'LLM_PROVIDER', 'anthropic')
        logger.info(f"[job:{job_id}] Calling LLM provider '{provider_name}' for generation")
        llm = get_llm_client()
        raw_cases = llm.generate_from_jira(
            issue_data,
            page_schema_text=page_schema_text,
            code_content=code_content
        )

        # Store which provider + model was used for traceability
        job.model_version = f"{provider_name}/{getattr(dj_settings, 'LLM_MODEL', '') or 'default'}"

        # ── 4. Persist as draft TestCases ──────────────────────────────────────
        created_ids = []
        for tc_data in raw_cases:
            tc = TestCase.objects.create(
                project=job.project,
                title=tc_data['title'],
                source={'type': 'jira', 'ref': job.source_ref},
                type=tc_data['type'],
                priority=tc_data['priority'],
                preconditions=tc_data['preconditions'],
                required_test_data=tc_data['required_test_data'],
                steps=tc_data['steps'],
                api_assertions=tc_data['api_assertions'],
                status=TestCase.STATUS_DRAFT,
                generation_job=job,
            )
            created_ids.append(str(tc.id))
            logger.info(f"[job:{job_id}] Created TestCase {tc.id}: {tc.title}")

        # ── 5. Mark job done ───────────────────────────────────────────────────
        job.status = GenerationJob.STATUS_DONE
        job.output_case_ids = created_ids
        job.save(update_fields=['status', 'output_case_ids', 'updated_at'])
        logger.info(f"[job:{job_id}] Done. Generated {len(created_ids)} test cases.")

    except (JiraClientError, LLMClientError, Exception) as exc:
        logger.exception(f"[job:{job_id}] Generation failed: {exc}")
        job.status = GenerationJob.STATUS_FAILED
        job.error = str(exc)
        job.save(update_fields=['status', 'error', 'updated_at'])
        raise self.retry(exc=exc)


@shared_task(bind=True)
def generate_from_diff(self, job_id: str):
    """Phase 2 stub: generate test cases from a code diff / PR."""
    from testcases.models import GenerationJob
    try:
        job = GenerationJob.objects.get(id=job_id)
        job.status = GenerationJob.STATUS_FAILED
        job.error = 'Code-diff generation not yet implemented (Phase 2).'
        job.save(update_fields=['status', 'error', 'updated_at'])
    except GenerationJob.DoesNotExist:
        pass
    logger.warning(f"generate_from_diff called (job:{job_id}) — not yet implemented.")
