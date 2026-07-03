"""
Celery task: execute a TestRun.

Flow:
1. Load run + all test cases.
2. Decrypt credential set just-in-time.
3. Compile each test case to a script file.
4. Spawn subprocess (pytest or playwright) with secrets injected as env vars.
5. Capture stdout/stderr; parse pass/fail.
6. Scrub secret values from captured logs before storage.
7. Save artifacts (screenshots, video) to local filesystem.
8. Update TestRunResult rows; mark run complete.
"""
import logging
import os
import shutil
import subprocess
import time
from pathlib import Path

from celery import shared_task
from django.conf import settings
from django.utils import timezone

from core.encryption import decrypt_dict, redact_secrets

logger = logging.getLogger(__name__)

ARTIFACT_ROOT = Path(settings.ARTIFACT_STORAGE_ROOT)


def _run_artifact_dir(run_id: str) -> Path:
    d = ARTIFACT_ROOT / 'runs' / run_id
    d.mkdir(parents=True, exist_ok=True)
    return d


def _collect_artifacts(run_dir: Path, result_dir: Path) -> list[str]:
    """Move any screenshots/videos from result_dir into run_dir and return relative paths."""
    paths = []
    for ext in ('*.png', '*.jpg', '*.webp', '*.mp4', '*.zip', '*.har'):
        for f in result_dir.glob(ext):
            dest = run_dir / f.name
            shutil.move(str(f), str(dest))
            paths.append(f.name)
    return paths


def _run_pytest(script_path: Path, env_vars: dict, run_dir: Path) -> tuple[bool, str]:
    """Run a pytest file and return (passed, log_output)."""
    cmd = ['python', '-m', 'pytest', str(script_path), '-v', '--tb=short', '--no-header']
    result = subprocess.run(
        cmd,
        env={**os.environ, **env_vars},
        capture_output=True,
        text=True,
        timeout=120,
        cwd=str(run_dir),
    )
    output = result.stdout + '\n' + result.stderr
    passed = result.returncode == 0
    return passed, output


def _run_playwright(script_path: Path, env_vars: dict, run_dir: Path) -> tuple[bool, str]:
    """Run a Playwright TypeScript spec and return (passed, log_output)."""
    # Check if npx + playwright is available
    npx_path = shutil.which('npx')
    if not npx_path:
        return False, 'npx not found — install Node.js to run Playwright tests.'

    screenshot_dir = run_dir / 'screenshots'
    screenshot_dir.mkdir(exist_ok=True)

    cmd = [
        npx_path, 'playwright', 'test',
        str(script_path),
        '--headed',
        '--reporter=line',
        f'--output={run_dir}',
    ]
    result = subprocess.run(
        cmd,
        env={**os.environ, **env_vars, 'PLAYWRIGHT_SCREENSHOTS': str(screenshot_dir)},
        capture_output=True,
        text=True,
        timeout=300,
        cwd=str(settings.BASE_DIR),
    )
    output = result.stdout + '\n' + result.stderr
    passed = result.returncode == 0
    return passed, output


@shared_task(bind=True, max_retries=0)
def execute_run(self, run_id: str):
    """Execute all test cases in a TestRun sequentially."""
    from runs.models import TestRun, TestRunResult
    from execution.compiler import compile_test_case

    try:
        run = TestRun.objects.select_related(
            'environment', 'credential_set', 'project'
        ).get(id=run_id)
    except TestRun.DoesNotExist:
        logger.error(f"TestRun {run_id} not found")
        return

    logger.info(f"[run:{run_id}] Starting execution")
    run.status = TestRun.STATUS_RUNNING
    run.started_at = timezone.now()
    run.save(update_fields=['status', 'started_at'])

    run_dir = _run_artifact_dir(run_id)
    env = run.environment
    all_passed = True

    # Resolve credentials: prefer credential_set, then inline
    cred_data: dict = {}
    if run.credential_set:
        cred_data = run.credential_set.get_credentials()
    if run._inline_credentials_encrypted:
        inline = decrypt_dict(run._inline_credentials_encrypted)
        cred_data.update(inline)

    secret_values = list(cred_data.values())

    try:
        results = TestRunResult.objects.filter(test_run=run).select_related('test_case')

        for result in results:
            tc = result.test_case
            logger.info(f"[run:{run_id}] Running: {tc.title}")

            result.status = TestRunResult.STATUS_RUNNING
            result.save(update_fields=['status', 'updated_at'])

            start_time = time.time()
            artifact_paths = []
            passed = False
            log_output = ''
            error_msg = ''

            try:
                # Compile the test case to a script
                script_path, secret_keys, runner_type = compile_test_case(tc, env, cred_data)

                # Build env vars for subprocess (secrets injected here, not written to disk)
                env_vars = {
                    'QF_API_BASE_URL': env.base_api_url.rstrip('/') if env.base_api_url else '',
                    'QF_APP_BASE_URL': env.base_app_url.rstrip('/') if env.base_app_url else '',
                }
                for td in (tc.required_test_data or []):
                    key = td['key']
                    env_var = f'QF_{key.upper()}'
                    # Try to resolve value from credentials, then testcase default, then fallback settings
                    val = None
                    if key in cred_data:
                        val = cred_data[key]
                    else:
                        val = td.get('default')
                        if val in [None, 'superadmin', 'admin', 'username', 'email', '']:
                            val = getattr(settings, key.upper(), None)
                            if val is None:
                                val = getattr(settings, f'ADMIN_{key.upper()}', None)
                            if val is None:
                                if 'username' in key.lower() or 'email' in key.lower():
                                    val = getattr(settings, 'ADMIN_USERNAME', None)
                                elif 'password' in key.lower():
                                    val = getattr(settings, 'ADMIN_PASSWORD', None)
                    
                    if val is not None:
                        env_vars[env_var] = str(val)


                # Execute
                if runner_type == 'pytest':
                    passed, log_output = _run_pytest(script_path, env_vars, run_dir)
                else:
                    passed, log_output = _run_playwright(script_path, env_vars, run_dir)

                # Collect artifacts
                artifact_paths = _collect_artifacts(run_dir, run_dir)

            except subprocess.TimeoutExpired:
                error_msg = 'Test timed out after 300 seconds.'
                passed = False
                log_output = error_msg
            except Exception as exc:
                error_msg = str(exc)
                passed = False
                log_output = f'Execution error: {exc}'
                logger.exception(f"[run:{run_id}] Error running {tc.title}: {exc}")

            duration_ms = int((time.time() - start_time) * 1000)

            # Scrub secrets from logs before storing
            clean_log = redact_secrets(log_output, secret_values)
            clean_error = redact_secrets(error_msg, secret_values)

            result.status = TestRunResult.STATUS_PASSED if passed else TestRunResult.STATUS_FAILED
            result.duration_ms = duration_ms
            result.logs = clean_log
            result.error_message = clean_error
            result.artifact_paths = artifact_paths
            result.save(update_fields=[
                'status', 'duration_ms', 'logs', 'error_message',
                'artifact_paths', 'updated_at'
            ])

            if not passed:
                all_passed = False

            logger.info(f"[run:{run_id}] {'PASS' if passed else 'FAIL'}: {tc.title} ({duration_ms}ms)")

    except Exception as exc:
        logger.exception(f"[run:{run_id}] Run-level error: {exc}")
        run.status = TestRun.STATUS_ERROR
        run.finished_at = timezone.now()
        run.save(update_fields=['status', 'finished_at'])
        return

    run.status = TestRun.STATUS_PASSED if all_passed else TestRun.STATUS_FAILED
    run.finished_at = timezone.now()
    run.save(update_fields=['status', 'finished_at'])
    logger.info(f"[run:{run_id}] Completed. Status: {run.status}")
