"""Views for runs app."""
from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from .models import TestRun, TestRunResult
from .serializers import TestRunSerializer, TestRunSummarySerializer, TestRunResultSerializer


class TestRunViewSet(viewsets.ModelViewSet):
    queryset = TestRun.objects.select_related(
        'project', 'environment', 'credential_set'
    ).prefetch_related('test_cases', 'results__test_case').all()
    permission_classes = [permissions.AllowAny]

    def get_serializer_class(self):
        if self.action == 'list':
            return TestRunSummarySerializer
        return TestRunSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        project_id = self.request.query_params.get('project')
        status_filter = self.request.query_params.get('status')
        if project_id:
            qs = qs.filter(project_id=project_id)
        if status_filter:
            qs = qs.filter(status=status_filter)
        return qs

    @action(detail=True, methods=['post'])
    def execute(self, request, pk=None):
        """Enqueue the Celery task to execute this run."""
        from execution.tasks import execute_run
        run = self.get_object()

        if run.status not in [TestRun.STATUS_PENDING, TestRun.STATUS_ERROR]:
            return Response(
                {'detail': f'Run is already in state: {run.status}'},
                status=status.HTTP_400_BAD_REQUEST
            )

        run.status = TestRun.STATUS_PENDING
        run.save(update_fields=['status'])
        execute_run.delay(str(run.id))

        return Response({'detail': 'Run enqueued.', 'run_id': str(run.id)})

    @action(detail=True, methods=['get'])
    def status_poll(self, request, pk=None):
        """Lightweight polling endpoint for run status + result counts."""
        run = self.get_object()
        return Response({
            'id': str(run.id),
            'status': run.status,
            'pass_count': run.pass_count,
            'fail_count': run.fail_count,
            'total_count': run.total_count,
            'started_at': run.started_at,
            'finished_at': run.finished_at,
        })


class TestRunResultViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = TestRunResult.objects.select_related('test_run', 'test_case').all()
    serializer_class = TestRunResultSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        qs = super().get_queryset()
        run_id = self.request.query_params.get('run')
        if run_id:
            qs = qs.filter(test_run_id=run_id)
        return qs
