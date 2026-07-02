"""
Unified multi-provider LLM client for QAForge test case generation.

Supported providers (set LLM_PROVIDER in .env):
  anthropic  — Claude Sonnet / Haiku / Opus (default)
  openai     — GPT-4o, GPT-4-turbo, GPT-3.5-turbo
  gemini     — Google Gemini 1.5 Pro / Flash (has free tier)
  groq       — Groq-hosted Llama 3 / Mixtral (generous free tier, very fast)
  ollama     — Local Ollama models (completely free, runs on your machine)

Each provider implements BaseProvider and returns the same structured output.
The generation tasks import `get_llm_client()` — no other code needs to change.
"""
from __future__ import annotations

import json
import logging
import time
from abc import ABC, abstractmethod
from typing import Any

from django.conf import settings

logger = logging.getLogger(__name__)

# ── Shared prompt templates (same as before) ───────────────────────────────────

SYSTEM_PROMPT = """You are QAForge, an expert QA engineer AI that generates structured test cases.
You must ALWAYS respond with valid JSON matching the schema exactly. Do not add explanatory prose outside the JSON.

The test case step DSL supports these action types:
- login: {"action": "login", "params": {"username": "{var}", "password": "{var}"}}
- navigate: {"action": "navigate", "target": "/path/or/url"}  — simple page.goto()
- navigate_and_wait: {"action": "navigate_and_wait", "target": "/path"} — goto + waitUntil networkidle
- click: {"action": "click", "target": "CSS_selector"}  — use for sidebar links AND buttons
- fill: {"action": "fill", "target": "CSS_selector", "value": "text or {var}"}
- assert: {"action": "assert", "type": "visible_text|present|not_present|url_contains", "target": "CSS_selector_or_url", "value": "expected"}
- wait: {"action": "wait", "ms": 1000}
- wait_for_selector: {"action": "wait_for_selector", "target": "CSS_selector"} — smart wait until element appears
- wait_for_network_idle: {"action": "wait_for_network_idle", "timeout": 10000}
- api_call: {"action": "api_call", "method": "GET|POST|PUT|DELETE|PATCH", "endpoint": "/api/...", "body": {}, "expected_status": 200}

CRITICAL RULES:
1. ONLY use CSS selectors that appear in the provided PAGE DOM SCHEMA section. Never invent selectors.
2. For React SPAs: after login, navigate to internal pages via CLICK on the sidebar/nav link (`a[href="/path"]`), NOT navigate. Use navigate only for the login page.
3. After clicking navigation links, always add wait_for_selector to wait for data to load.
4. For React Data Table Component rows: use `div.rdt_TableRow` NOT `table tbody tr`.
5. When asserting on lists of elements, the assertion targets the FIRST matching element automatically.

For API test cases (type=api), use api_call steps.
For UI test cases (type=ui), use browser interaction steps.
For e2e test cases (type=e2e), combine both.

Variable references use {variable_name} syntax matching keys in required_test_data.
"""

JIRA_GENERATION_PROMPT = """Generate comprehensive test cases for this Jira {issue_type}: {issue_key}

**Summary:** {summary}

**Description:**
{description}

**Acceptance Criteria:**
{acceptance_criteria}

**Priority:** {priority}
**Labels:** {labels}
**Linked Issues:** {linked_issues}

{page_schema_section}

{code_context_section}

Identify and generate a focused set of the most important test cases (maximum 5-6 total) to cover the requirements comprehensively without exceeding token limits. Do not generate minor variations or redundant cases.

Generate test cases covering:
1. Happy path(s) — all ACs passing
2. Validation errors — missing/invalid inputs
3. Authorization boundaries — wrong roles/permissions
4. Edge cases implied by the description

For Bugs: include a regression test that reproduces the bug and asserts the fix.

IMPORTANT: Use ONLY the selectors listed in the PAGE DOM SCHEMA above. Do not invent or guess any CSS selectors.

Respond with ONLY this JSON structure:
{{
  "test_cases": [
    {{
      "title": "string (max 200 chars)",
      "type": "api" | "ui" | "e2e",
      "priority": "high" | "medium" | "low",
      "preconditions": ["string"],
      "required_test_data": [
        {{"key": "string", "type": "string" | "secret" | "enum", "options": ["string"], "secret": false, "default": "string", "description": "string"}}
      ],
      "steps": [
        {{"action": "...", ...}}
      ],
      "api_assertions": [
        {{"endpoint": "/api/...", "method": "POST", "expected_status": 400, "expected_body_contains": {{}}}}
      ]
    }}
  ]
}}
"""


# ── Exception ──────────────────────────────────────────────────────────────────

class LLMClientError(Exception):
    pass


# ── Base provider ──────────────────────────────────────────────────────────────

class BaseProvider(ABC):
    """All providers implement this interface."""

    provider_name: str = "base"
    max_retries: int = 3

    @abstractmethod
    def _call_api(self, system_prompt: str, user_prompt: str) -> str:
        """Call the provider API and return raw text response."""
        ...

    def generate_from_jira(self, issue_data: dict, page_schema_text: str = '', code_content: str = '') -> list[dict]:
        """Public entry: Jira issue dict → list of validated test case dicts.

        Args:
            issue_data: Parsed Jira issue fields.
            page_schema_text: Optional pre-formatted DOM schema string from PageInspector.
                              If provided, injected into the prompt so LLM uses real selectors.
            code_content: Optional string containing source code file context.
        """
        code_section = ''
        if code_content:
            code_section = (
                "## CODE IMPLEMENTATION CONTEXT\n\n"
                "Analyze this source code to identify precise validation rules, "
                "constraints, error handling paths, and UI classes:\n\n"
                f"```\n{code_content}\n```"
            )

        prompt = JIRA_GENERATION_PROMPT.format(
            issue_type=issue_data.get('issue_type', 'Task'),
            issue_key=issue_data.get('key', ''),
            summary=issue_data.get('summary', ''),
            description=issue_data.get('description', '(no description)'),
            acceptance_criteria=issue_data.get('acceptance_criteria', '(none provided)'),
            priority=issue_data.get('priority', 'Medium'),
            labels=', '.join(issue_data.get('labels', [])) or 'none',
            linked_issues=json.dumps(issue_data.get('linked_issues', []), indent=2) or '[]',
            page_schema_section=page_schema_text or '',
            code_context_section=code_section,
        )

        last_error: Exception = LLMClientError("No attempts made")
        for attempt in range(self.max_retries):
            try:
                raw = self._call_api(SYSTEM_PROMPT, prompt)
                return self._parse_and_validate(raw)
            except (LLMClientError, json.JSONDecodeError) as e:
                last_error = e
                wait = 2 ** attempt
                logger.warning(f"[{self.provider_name}] Attempt {attempt + 1} failed: {e}. Retrying in {wait}s…")
                if attempt < self.max_retries - 1:
                    time.sleep(wait)

        raise LLMClientError(
            f"[{self.provider_name}] Failed after {self.max_retries} attempts: {last_error}"
        )

    def _parse_and_validate(self, content: str) -> list[dict]:
        content = content.strip()
        # Strip markdown code fences if the model wraps the response
        if content.startswith('```'):
            lines = content.split('\n')
            end = len(lines) - 1 if lines[-1].strip() == '```' else len(lines)
            content = '\n'.join(lines[1:end])

        try:
            data = json.loads(content)
        except json.JSONDecodeError:
            # Try to extract the first JSON object from the response
            start = content.find('{')
            if start != -1:
                data = json.loads(content[start:])
            else:
                raise LLMClientError(f"[{self.provider_name}] Response is not JSON: {content[:200]}")

        test_cases = data.get('test_cases', [])
        if not isinstance(test_cases, list):
            raise LLMClientError(f"[{self.provider_name}] Response missing 'test_cases' list")

        return [self._validate_test_case(tc) for tc in test_cases]

    def _validate_test_case(self, tc: Any) -> dict:
        if not isinstance(tc, dict):
            raise LLMClientError(f"Test case must be a dict, got {type(tc)}")
        title = tc.get('title', '').strip()
        if not title:
            raise LLMClientError("Test case missing 'title'")
        return {
            'title': title[:200],
            'type': tc.get('type', 'api') if tc.get('type') in ('api', 'ui', 'e2e') else 'api',
            'priority': tc.get('priority', 'medium') if tc.get('priority') in ('high', 'medium', 'low') else 'medium',
            'preconditions': tc.get('preconditions', []) if isinstance(tc.get('preconditions'), list) else [],
            'required_test_data': tc.get('required_test_data', []) if isinstance(tc.get('required_test_data'), list) else [],
            'steps': tc.get('steps', []) if isinstance(tc.get('steps'), list) else [],
            'api_assertions': tc.get('api_assertions', []) if isinstance(tc.get('api_assertions'), list) else [],
        }


# ── Anthropic (Claude) provider ────────────────────────────────────────────────

class AnthropicProvider(BaseProvider):
    provider_name = "anthropic"

    def __init__(self):
        api_key = settings.LLM_CONFIG.get('api_key') or settings.ANTHROPIC_API_KEY
        if not api_key:
            raise LLMClientError(
                "Anthropic provider requires ANTHROPIC_API_KEY in .env"
            )
        import anthropic as _anthropic
        self.client = _anthropic.Anthropic(api_key=api_key)
        self.model = settings.LLM_CONFIG.get('model', 'claude-sonnet-4-5')

    def _call_api(self, system_prompt: str, user_prompt: str) -> str:
        response = self.client.messages.create(
            model=self.model,
            max_tokens=8192,
            system=system_prompt,
            messages=[{'role': 'user', 'content': user_prompt}],
        )
        return response.content[0].text


# ── OpenAI (GPT) provider ──────────────────────────────────────────────────────

class OpenAIProvider(BaseProvider):
    provider_name = "openai"

    def __init__(self):
        api_key = settings.LLM_CONFIG.get('api_key')
        if not api_key:
            raise LLMClientError(
                "OpenAI provider requires LLM_API_KEY in .env"
            )
        from openai import OpenAI
        self.client = OpenAI(
            api_key=api_key,
            base_url=settings.LLM_CONFIG.get('base_url'),  # allow custom endpoints
        )
        self.model = settings.LLM_CONFIG.get('model', 'gpt-4o')

    def _call_api(self, system_prompt: str, user_prompt: str) -> str:
        response = self.client.chat.completions.create(
            model=self.model,
            messages=[
                {'role': 'system', 'content': system_prompt},
                {'role': 'user', 'content': user_prompt},
            ],
            max_tokens=8192,
            response_format={'type': 'json_object'},  # force JSON mode
        )
        return response.choices[0].message.content or ''


# ── Google Gemini provider ─────────────────────────────────────────────────────

class GeminiProvider(BaseProvider):
    provider_name = "gemini"

    def __init__(self):
        api_key = settings.LLM_CONFIG.get('api_key')
        if not api_key:
            raise LLMClientError(
                "Gemini provider requires LLM_API_KEY in .env (get one free at aistudio.google.com)"
            )
        import google.generativeai as genai
        genai.configure(api_key=api_key)
        model_name = settings.LLM_CONFIG.get('model', 'gemini-1.5-flash')
        self.model = genai.GenerativeModel(
            model_name=model_name,
            system_instruction=SYSTEM_PROMPT,
            generation_config=genai.types.GenerationConfig(
                response_mime_type='application/json',
                max_output_tokens=8192,
            ),
        )

    def _call_api(self, system_prompt: str, user_prompt: str) -> str:
        response = self.model.generate_content(user_prompt)
        return response.text


# ── Groq provider ──────────────────────────────────────────────────────────────

class GroqProvider(BaseProvider):
    """
    Groq runs open-source models (Llama 3, Mixtral) with very generous free tier
    and extremely fast inference. Get a free key at console.groq.com.
    """
    provider_name = "groq"

    def __init__(self):
        api_key = settings.LLM_CONFIG.get('api_key')
        if not api_key:
            raise LLMClientError(
                "Groq provider requires LLM_API_KEY in .env (free tier at console.groq.com)"
            )
        from groq import Groq
        self.client = Groq(api_key=api_key)
        self.model = settings.LLM_CONFIG.get('model', 'llama-3.3-70b-versatile')

    def _call_api(self, system_prompt: str, user_prompt: str) -> str:
        response = self.client.chat.completions.create(
            model=self.model,
            messages=[
                {'role': 'system', 'content': system_prompt},
                {'role': 'user', 'content': user_prompt},
            ],
            max_tokens=8192,
            response_format={'type': 'json_object'},
        )
        return response.choices[0].message.content or ''


# ── Ollama provider (local, completely free) ───────────────────────────────────

class OllamaProvider(BaseProvider):
    """
    Ollama runs LLMs locally — no API key, no cost, no data leaving your machine.
    Install from ollama.ai then pull a model: ollama pull llama3.2 / mistral / gemma2
    """
    provider_name = "ollama"

    def __init__(self):
        # Ollama uses the OpenAI-compatible API by default at localhost:11434
        base_url = settings.LLM_CONFIG.get('base_url', 'http://localhost:11434/v1')
        from openai import OpenAI
        self.client = OpenAI(api_key='ollama', base_url=base_url)  # key is ignored by Ollama
        self.model = settings.LLM_CONFIG.get('model', 'llama3.2')

    def _call_api(self, system_prompt: str, user_prompt: str) -> str:
        response = self.client.chat.completions.create(
            model=self.model,
            messages=[
                {'role': 'system', 'content': system_prompt},
                {'role': 'user', 'content': user_prompt},
            ],
            max_tokens=8192,
        )
        return response.choices[0].message.content or ''


# ── Any OpenAI-compatible endpoint (Together AI, Fireworks, etc.) ──────────────

class OpenAICompatibleProvider(BaseProvider):
    """
    Catch-all for any OpenAI-compatible API (Together AI, Fireworks AI,
    Mistral AI, Anyscale, etc.). Set LLM_PROVIDER=openai_compat in .env.
    Requires LLM_API_KEY and LLM_BASE_URL.
    """
    provider_name = "openai_compat"

    def __init__(self):
        api_key = settings.LLM_CONFIG.get('api_key', 'dummy')
        base_url = settings.LLM_CONFIG.get('base_url')
        if not base_url:
            raise LLMClientError(
                "openai_compat provider requires LLM_BASE_URL in .env "
                "(e.g. https://api.together.xyz/v1)"
            )
        from openai import OpenAI
        self.client = OpenAI(api_key=api_key, base_url=base_url)
        self.model = settings.LLM_CONFIG.get('model', 'meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo')

    def _call_api(self, system_prompt: str, user_prompt: str) -> str:
        response = self.client.chat.completions.create(
            model=self.model,
            messages=[
                {'role': 'system', 'content': system_prompt},
                {'role': 'user', 'content': user_prompt},
            ],
            max_tokens=8192,
        )
        return response.choices[0].message.content or ''


# ── Provider registry ──────────────────────────────────────────────────────────

_PROVIDERS: dict[str, type[BaseProvider]] = {
    'anthropic': AnthropicProvider,
    'openai': OpenAIProvider,
    'gemini': GeminiProvider,
    'groq': GroqProvider,
    'ollama': OllamaProvider,
    'openai_compat': OpenAICompatibleProvider,
}


def get_llm_client() -> BaseProvider:
    """
    Factory: reads LLM_PROVIDER from settings and returns the matching provider.
    Falls back to Anthropic if not set.
    """
    provider_name = getattr(settings, 'LLM_PROVIDER', 'anthropic').lower()
    provider_cls = _PROVIDERS.get(provider_name)

    if provider_cls is None:
        raise LLMClientError(
            f"Unknown LLM_PROVIDER '{provider_name}'. "
            f"Valid options: {', '.join(_PROVIDERS.keys())}"
        )

    logger.info(f"Using LLM provider: {provider_name} / model: {settings.LLM_CONFIG.get('model', 'default')}")
    return provider_cls()


def list_providers() -> dict[str, dict]:
    """Return provider metadata for the settings UI."""
    return {
        'anthropic': {
            'name': 'Anthropic Claude',
            'free_tier': False,
            'requires_key': True,
            'key_url': 'https://console.anthropic.com/',
            'default_model': 'claude-sonnet-4-5',
            'models': ['claude-opus-4-5', 'claude-sonnet-4-5', 'claude-haiku-4-5'],
        },
        'openai': {
            'name': 'OpenAI GPT',
            'free_tier': False,
            'requires_key': True,
            'key_url': 'https://platform.openai.com/api-keys',
            'default_model': 'gpt-4o',
            'models': ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo', 'gpt-3.5-turbo'],
        },
        'gemini': {
            'name': 'Google Gemini',
            'free_tier': True,
            'requires_key': True,
            'key_url': 'https://aistudio.google.com/app/apikey',
            'default_model': 'gemini-1.5-flash',
            'models': ['gemini-1.5-pro', 'gemini-1.5-flash', 'gemini-2.0-flash-exp'],
        },
        'groq': {
            'name': 'Groq (Llama / Mixtral — Free Tier)',
            'free_tier': True,
            'requires_key': True,
            'key_url': 'https://console.groq.com/',
            'default_model': 'llama-3.3-70b-versatile',
            'models': [
                'llama-3.3-70b-versatile',
                'llama-3.1-8b-instant',
                'mixtral-8x7b-32768',
                'gemma2-9b-it',
            ],
        },
        'ollama': {
            'name': 'Ollama (Local — Completely Free)',
            'free_tier': True,
            'requires_key': False,
            'key_url': 'https://ollama.ai',
            'default_model': 'llama3.2',
            'models': ['llama3.2', 'llama3.1', 'mistral', 'gemma2', 'qwen2.5', 'phi3.5'],
        },
        'openai_compat': {
            'name': 'OpenAI-Compatible (Together AI, Fireworks, etc.)',
            'free_tier': True,
            'requires_key': True,
            'key_url': 'https://api.together.ai/',
            'default_model': 'meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo',
            'models': [
                'meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo',
                'meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo',
                'mistralai/Mistral-7B-Instruct-v0.3',
                'google/gemma-2-9b-it',
            ],
        },
    }
