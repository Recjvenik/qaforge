"""ViewSets for testcases app."""
from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from .models import TestCase, GenerationJob
from .serializers import (
    TestCaseSerializer, TestCaseSummarySerializer,
    GenerationJobSerializer
)


class TestCaseViewSet(viewsets.ModelViewSet):
    queryset = TestCase.objects.select_related('project', 'generation_job').prefetch_related('versions').all()
    permission_classes = [permissions.AllowAny]

    def get_serializer_class(self):
        if self.action == 'list':
            return TestCaseSummarySerializer
        return TestCaseSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        project_id = self.request.query_params.get('project')
        status_filter = self.request.query_params.get('status')
        type_filter = self.request.query_params.get('type')
        if project_id:
            qs = qs.filter(project_id=project_id)
        if status_filter:
            qs = qs.filter(status=status_filter)
        if type_filter:
            qs = qs.filter(type=type_filter)
        return qs

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        """Mark a test case as approved, making it runnable."""
        tc = self.get_object()
        if tc.status == TestCase.STATUS_ARCHIVED:
            return Response(
                {'detail': 'Cannot approve an archived test case.'},
                status=status.HTTP_400_BAD_REQUEST
            )
        tc.approve()
        return Response(TestCaseSerializer(tc).data)

    @action(detail=True, methods=['post'])
    def archive(self, request, pk=None):
        """Archive a test case."""
        tc = self.get_object()
        tc.archive()
        return Response(TestCaseSerializer(tc).data)


class GenerationJobViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = GenerationJob.objects.select_related('project').all()
    serializer_class = GenerationJobSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        qs = super().get_queryset()
        project_id = self.request.query_params.get('project')
        if project_id:
            qs = qs.filter(project_id=project_id)
        return qs
