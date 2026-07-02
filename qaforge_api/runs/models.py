"""TestRun and TestRunResult models."""
import uuid
from django.db import models
from projects.models import Project, Environment, CredentialSet
from testcases.models import TestCase


class TestRun(models.Model):
    STATUS_PENDING = 'pending'
    STATUS_RUNNING = 'running'
    STATUS_PASSED = 'passed'
    STATUS_FAILED = 'failed'
    STATUS_ERROR = 'error'
    STATUS_CHOICES = [
        (STATUS_PENDING, 'Pending'),
        (STATUS_RUNNING, 'Running'),
        (STATUS_PASSED, 'Passed'),
        (STATUS_FAILED, 'Failed'),
        (STATUS_ERROR, 'Error'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='runs')
    environment = models.ForeignKey(Environment, on_delete=models.PROTECT, related_name='runs')
    credential_set = models.ForeignKey(
        CredentialSet, null=True, blank=True,
        on_delete=models.SET_NULL, related_name='runs'
    )
    test_cases = models.ManyToManyField(TestCase, related_name='runs')
    # Override credentials — inline key-value for this run only (encrypted)
    _inline_credentials_encrypted = models.TextField(
        db_column='inline_credentials_encrypted', blank=True, default=''
    )
    triggered_by = models.CharField(max_length=255, blank=True, default='manual')
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default=STATUS_PENDING)
    started_at = models.DateTimeField(null=True, blank=True)
    finished_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"Run {self.id} [{self.status}]"

    @property
    def pass_count(self):
        return self.results.filter(status=TestRunResult.STATUS_PASSED).count()

    @property
    def fail_count(self):
        return self.results.filter(status=TestRunResult.STATUS_FAILED).count()

    @property
    def total_count(self):
        return self.results.count()


class TestRunResult(models.Model):
    STATUS_PENDING = 'pending'
    STATUS_RUNNING = 'running'
    STATUS_PASSED = 'passed'
    STATUS_FAILED = 'failed'
    STATUS_ERROR = 'error'
    STATUS_SKIPPED = 'skipped'
    STATUS_CHOICES = [
        (STATUS_PENDING, 'Pending'),
        (STATUS_RUNNING, 'Running'),
        (STATUS_PASSED, 'Passed'),
        (STATUS_FAILED, 'Failed'),
        (STATUS_ERROR, 'Error'),
        (STATUS_SKIPPED, 'Skipped'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    test_run = models.ForeignKey(TestRun, on_delete=models.CASCADE, related_name='results')
    test_case = models.ForeignKey(TestCase, on_delete=models.PROTECT, related_name='results')
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default=STATUS_PENDING)
    duration_ms = models.PositiveIntegerField(null=True, blank=True)
    # JSON list of relative paths under ARTIFACT_STORAGE_ROOT/runs/{run_id}/
    artifact_paths = models.JSONField(default=list)
    logs = models.TextField(blank=True)
    error_message = models.TextField(blank=True)
    self_heal_suggestions = models.JSONField(default=list)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['created_at']

    def __str__(self):
        return f"{self.test_case.title} → {self.status}"
