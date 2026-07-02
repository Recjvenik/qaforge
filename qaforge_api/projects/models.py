"""Projects app models: Project, Environment, CredentialSet."""
import uuid
from django.db import models
from core.encryption import encrypt_dict, decrypt_dict


class Project(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    jira_project_key = models.CharField(max_length=50, blank=True)
    repo_url = models.URLField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return self.name


class Environment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='environments')
    name = models.CharField(max_length=100)  # e.g. "local", "staging"
    base_api_url = models.URLField()
    base_app_url = models.URLField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = [('project', 'name')]
        ordering = ['name']

    def __str__(self):
        return f"{self.project.name} / {self.name}"


class CredentialSet(models.Model):
    """Named, reusable, encrypted credential bundle scoped to a project."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='credential_sets')
    name = models.CharField(max_length=255)
    allowed_environments = models.ManyToManyField(Environment, blank=True)
    # Encrypted JSON blob — never stored in plaintext
    _encrypted_data = models.TextField(db_column='encrypted_data', blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.project.name} / {self.name}"

    def set_credentials(self, data: dict):
        """Encrypt and store a key-value dict of credentials."""
        self._encrypted_data = encrypt_dict(data)

    def get_credentials(self) -> dict:
        """Decrypt and return credentials as a dict."""
        return decrypt_dict(self._encrypted_data)

    @property
    def credential_keys(self) -> list:
        """Return only the keys (safe to expose), not values."""
        creds = self.get_credentials()
        return list(creds.keys())
