"""Views for the generation app."""
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import permissions, status
from django.conf import settings
from testcases.models import GenerationJob
from testcases.serializers import GenerationJobSerializer
from generation.llm_client import list_providers


class GenerateFromJiraView(APIView):
    """
    POST /api/generation/from-jira/
    Body: {"project": "<uuid>", "issue_key": "CMS-482"}
    Creates a GenerationJob and enqueues the Celery task.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        from projects.models import Project
        from generation.tasks import generate_from_jira

        project_id = request.data.get('project')
        issue_key = request.data.get('issue_key', '').strip().upper()
        code_file_path = request.data.get('code_file_path', '').strip()
        code_context = request.data.get('code_context', '').strip()

        if not project_id or not issue_key:
            return Response(
                {'detail': 'Both "project" and "issue_key" are required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            project = Project.objects.get(id=project_id)
        except Project.DoesNotExist:
            return Response({'detail': 'Project not found.'}, status=status.HTTP_404_NOT_FOUND)

        job = GenerationJob.objects.create(
            project=project,
            source_type=GenerationJob.SOURCE_JIRA,
            source_ref=issue_key,
        )

        generate_from_jira.delay(
            str(job.id),
            code_file_path=code_file_path,
            code_context=code_context
        )

        return Response(GenerationJobSerializer(job).data, status=status.HTTP_202_ACCEPTED)


class GenerateFromDiffView(APIView):
    """
    POST /api/generation/from-diff/  (Phase 2 stub)
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        from projects.models import Project
        from generation.tasks import generate_from_diff

        project_id = request.data.get('project')
        pr_url = request.data.get('pr_url', '').strip()

        if not project_id or not pr_url:
            return Response(
                {'detail': 'Both "project" and "pr_url" are required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            project = Project.objects.get(id=project_id)
        except Project.DoesNotExist:
            return Response({'detail': 'Project not found.'}, status=status.HTTP_404_NOT_FOUND)

        job = GenerationJob.objects.create(
            project=project,
            source_type=GenerationJob.SOURCE_DIFF,
            source_ref=pr_url,
        )

        generate_from_diff.delay(str(job.id))

        return Response(GenerationJobSerializer(job).data, status=status.HTTP_202_ACCEPTED)


class LLMProvidersView(APIView):
    """
    GET /api/generation/llm-providers/
    Returns metadata about all supported LLM providers.
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        providers = list_providers()
        active_provider = getattr(settings, 'LLM_PROVIDER', 'anthropic')
        active_model = getattr(settings, 'LLM_MODEL', '') or None
        return Response({
            'active_provider': active_provider,
            'active_model': active_model,
            'providers': providers,
        })


class LLMConfigView(APIView):
    """
    GET /api/generation/llm-config/
    Returns the current active LLM provider and model (safe — no key values).
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        active_provider = getattr(settings, 'LLM_PROVIDER', 'anthropic')
        active_model = getattr(settings, 'LLM_MODEL', '') or None
        api_key_set = bool(getattr(settings, 'LLM_API_KEY', '') or getattr(settings, 'ANTHROPIC_API_KEY', ''))
        providers = list_providers()
        provider_info = providers.get(active_provider, {})
        return Response({
            'provider': active_provider,
            'provider_name': provider_info.get('name', active_provider),
            'model': active_model or provider_info.get('default_model', ''),
            'api_key_configured': api_key_set,
            'free_tier': provider_info.get('free_tier', False),
        })


class InspectPageView(APIView):
    """
    POST /api/generation/inspect-page/

    Crawls a live app page and returns its real DOM schema.
    Used before test generation to ensure selectors are accurate.

    Body:
    {
        "base_url": "https://deb.careers360.de",   // or http://localhost:3000
        "page_path": "/cms/author",
        "login_path": "/cms/login",                // optional, default /cms/login
        "username": "admin@example.com",
        "password": "secret",
        "email_selector": "input[placeholder='Email']",   // optional
        "password_selector": "input[placeholder='Password']", // optional
        "submit_selector": "button.cmslogin-submit"  // optional
    }

    Returns:
    {
        "schema": { inputs, buttons, selects, react_selects, data_table, ... },
        "schema_text": "## REAL PAGE DOM SCHEMA ..."  // ready for LLM injection
    }
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        from generation.page_inspector import PageInspector, format_schema_for_prompt

        base_url = request.data.get('base_url', '').strip().rstrip('/')
        page_path = request.data.get('page_path', '').strip()
        login_path = request.data.get('login_path', '/cms/login').strip()
        username = request.data.get('username', '').strip()
        password = request.data.get('password', '').strip()
        email_selector = request.data.get('email_selector', "input[placeholder='Email']")
        password_selector = request.data.get('password_selector', "input[placeholder='Password']")
        submit_selector = request.data.get('submit_selector', 'button.cmslogin-submit')

        if not base_url or not page_path:
            return Response(
                {'detail': 'Both "base_url" and "page_path" are required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            inspector = PageInspector(
                base_url=base_url,
                login_path=login_path,
                username=username,
                password=password,
                email_selector=email_selector,
                password_selector=password_selector,
                submit_selector=submit_selector,
            )
            schema = inspector.inspect(page_path)
            schema_text = format_schema_for_prompt({page_path: schema})

            return Response({
                'schema': schema,
                'schema_text': schema_text,
                'page_path': page_path,
                'base_url': base_url,
            })

        except Exception as exc:
            return Response(
                {'detail': f'Page inspection failed: {exc}'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

