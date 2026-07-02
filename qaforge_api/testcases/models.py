"""TestCase and GenerationJob models."""
import uuid
from django.db import models
from projects.models import Project


class TestCase(models.Model):
    """
    A single test case generated from a Jira ticket or code diff.
    Steps and assertions are stored as structured JSON (DSL), not raw code.
    """
    STATUS_DRAFT = 'draft'
    STATUS_APPROVED = 'approved'
    STATUS_ARCHIVED = 'archived'
    STATUS_CHOICES = [
        (STATUS_DRAFT, 'Draft'),
        (STATUS_APPROVED, 'Approved'),
        (STATUS_ARCHIVED, 'Archived'),
    ]

    TYPE_API = 'api'
    TYPE_UI = 'ui'
    TYPE_E2E = 'e2e'
    TYPE_CHOICES = [
        (TYPE_API, 'API'),
        (TYPE_UI, 'UI'),
        (TYPE_E2E, 'End-to-End'),
    ]

    PRIORITY_HIGH = 'high'
    PRIORITY_MEDIUM = 'medium'
    PRIORITY_LOW = 'low'
    PRIORITY_CHOICES = [
        (PRIORITY_HIGH, 'High'),
        (PRIORITY_MEDIUM, 'Medium'),
        (PRIORITY_LOW, 'Low'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='test_cases')
    title = models.CharField(max_length=500)
    source = models.JSONField(default=dict, help_text='{"type": "jira"|"diff", "ref": "CMS-482"}')
    type = models.CharField(max_length=10, choices=TYPE_CHOICES, default=TYPE_API)
    priority = models.CharField(max_length=10, choices=PRIORITY_CHOICES, default=PRIORITY_MEDIUM)
    preconditions = models.JSONField(default=list, help_text='List of precondition strings')
    required_test_data = models.JSONField(
        default=list,
        help_text='[{"key": "username", "type": "string"|"secret"|"enum", "options": [...], "secret": bool}]'
    )
    steps = models.JSONField(
        default=list,
        help_text='[{"action": "click", "target": "#btn", "value": "..."}]'
    )
    api_assertions = models.JSONField(
        default=list,
        help_text='[{"endpoint": "/api/...", "method": "POST", "expected_status": 400}]'
    )
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default=STATUS_DRAFT)
    version = models.PositiveIntegerField(default=1)
    generation_job = models.ForeignKey(
        'GenerationJob', null=True, blank=True,
        on_delete=models.SET_NULL, related_name='generated_cases'
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"[{self.type.upper()}] {self.title}"

    def approve(self):
        self.status = self.STATUS_APPROVED
        self.save(update_fields=['status', 'updated_at'])

    def archive(self):
        self.status = self.STATUS_ARCHIVED
        self.save(update_fields=['status', 'updated_at'])


class TestCaseVersion(models.Model):
    """Immutable snapshot of a TestCase at a given version."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    test_case = models.ForeignKey(TestCase, on_delete=models.CASCADE, related_name='versions')
    version = models.PositiveIntegerField()
    title = models.CharField(max_length=500)
    steps = models.JSONField(default=list)
    api_assertions = models.JSONField(default=list)
    required_test_data = models.JSONField(default=list)
    preconditions = models.JSONField(default=list)
    saved_at = models.DateTimeField(auto_now_add=True)
    saved_by = models.ForeignKey(
        'auth.User', null=True, blank=True,
        on_delete=models.SET_NULL, related_name='+'
    )

    class Meta:
        ordering = ['-version']
        unique_together = [('test_case', 'version')]

    def __str__(self):
        return f"{self.test_case.title} v{self.version}"


class GenerationJob(models.Model):
    """Tracks a single AI generation request (Jira ticket or code diff)."""
    STATUS_PENDING = 'pending'
    STATUS_RUNNING = 'running'
    STATUS_DONE = 'done'
    STATUS_FAILED = 'failed'
    STATUS_CHOICES = [
        (STATUS_PENDING, 'Pending'),
        (STATUS_RUNNING, 'Running'),
        (STATUS_DONE, 'Done'),
        (STATUS_FAILED, 'Failed'),
    ]

    SOURCE_JIRA = 'jira'
    SOURCE_DIFF = 'diff'
    SOURCE_CHOICES = [
        (SOURCE_JIRA, 'Jira Ticket'),
        (SOURCE_DIFF, 'Code Diff / PR'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='generation_jobs')
    source_type = models.CharField(max_length=10, choices=SOURCE_CHOICES)
    source_ref = models.CharField(max_length=255, help_text='Jira issue key or PR URL')
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default=STATUS_PENDING)
    model_version = models.CharField(max_length=100, blank=True, default='claude-sonnet-4-5')
    prompt_version = models.CharField(max_length=50, blank=True, default='v1')
    output_case_ids = models.JSONField(default=list)
    error = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.source_type}:{self.source_ref} [{self.status}]"
