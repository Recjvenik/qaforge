"""Jira REST API v3 client for fetching issue data."""
import requests
from django.conf import settings


class JiraClientError(Exception):
    pass


class JiraClient:
    def __init__(self):
        self.base_url = settings.JIRA_BASE_URL.rstrip('/')
        self.email = settings.JIRA_USER_EMAIL
        self.token = settings.JIRA_API_TOKEN

        if not all([self.base_url, self.email, self.token]):
            raise JiraClientError(
                "Jira not configured. Set JIRA_BASE_URL, JIRA_USER_EMAIL, "
                "and JIRA_API_TOKEN in your .env file."
            )

    @property
    def _auth(self):
        return (self.email, self.token)

    @property
    def _headers(self):
        return {'Accept': 'application/json', 'Content-Type': 'application/json'}

    def fetch_issue(self, issue_key: str) -> dict:
        """
        Fetch a Jira issue and return a structured dict with:
        summary, description, acceptance_criteria, issue_type, status,
        priority, labels, comments, linked_issues
        """
        url = f"{self.base_url}/rest/api/3/issue/{issue_key}"
        try:
            resp = requests.get(url, auth=self._auth, headers=self._headers, timeout=15)
            resp.raise_for_status()
        except requests.RequestException as e:
            raise JiraClientError(f"Failed to fetch Jira issue {issue_key}: {e}") from e

        data = resp.json()
        fields = data.get('fields', {})

        # Extract description (Atlassian Document Format → plain text)
        description = self._adf_to_text(fields.get('description') or {})

        # Try to extract acceptance criteria from a custom field or description
        acceptance_criteria = self._extract_ac(fields)

        return {
            'key': issue_key,
            'summary': fields.get('summary', ''),
            'description': description,
            'acceptance_criteria': acceptance_criteria,
            'issue_type': (fields.get('issuetype') or {}).get('name', 'Task'),
            'status': (fields.get('status') or {}).get('name', 'Open'),
            'priority': (fields.get('priority') or {}).get('name', 'Medium'),
            'labels': fields.get('labels', []),
            'linked_issues': self._extract_links(fields.get('issuelinks', [])),
        }

    def post_comment(self, issue_key: str, body: str) -> None:
        """Post a plain-text comment to a Jira issue (Phase 2)."""
        url = f"{self.base_url}/rest/api/3/issue/{issue_key}/comment"
        payload = {
            'body': {
                'type': 'doc',
                'version': 1,
                'content': [{'type': 'paragraph', 'content': [{'type': 'text', 'text': body}]}]
            }
        }
        try:
            resp = requests.post(url, auth=self._auth, headers=self._headers, json=payload, timeout=15)
            resp.raise_for_status()
        except requests.RequestException as e:
            raise JiraClientError(f"Failed to post comment: {e}") from e

    # ── helpers ────────────────────────────────────────────────────────────────

    def _adf_to_text(self, node: dict, depth: int = 0) -> str:
        """Recursively extract plain text from Atlassian Document Format nodes."""
        if not node:
            return ''
        node_type = node.get('type', '')
        if node_type == 'text':
            return node.get('text', '')
        parts = []
        for child in node.get('content', []):
            parts.append(self._adf_to_text(child, depth + 1))
        separator = '\n' if node_type in ('paragraph', 'bulletList', 'orderedList', 'listItem', 'heading') else ''
        return separator.join(parts)

    def _extract_ac(self, fields: dict) -> str:
        """Try common custom field names for acceptance criteria."""
        for key in ['customfield_10016', 'customfield_10013', 'acceptance_criteria']:
            val = fields.get(key)
            if val:
                if isinstance(val, dict):
                    return self._adf_to_text(val)
                if isinstance(val, str):
                    return val
        return ''

    def _extract_links(self, links: list) -> list:
        out = []
        for link in links:
            related = link.get('inwardIssue') or link.get('outwardIssue')
            if related:
                out.append({
                    'key': related.get('key', ''),
                    'summary': (related.get('fields') or {}).get('summary', ''),
                    'type': link.get('type', {}).get('name', ''),
                })
        return out
