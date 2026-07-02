"""ViewSets for projects app."""
from rest_framework import viewsets, permissions
from .models import Project, Environment, CredentialSet
from .serializers import ProjectSerializer, EnvironmentSerializer, CredentialSetSerializer


class ProjectViewSet(viewsets.ModelViewSet):
    queryset = Project.objects.all()
    serializer_class = ProjectSerializer
    permission_classes = [permissions.AllowAny]  # TODO: restrict in production


class EnvironmentViewSet(viewsets.ModelViewSet):
    queryset = Environment.objects.select_related('project').all()
    serializer_class = EnvironmentSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        qs = super().get_queryset()
        project_id = self.request.query_params.get('project')
        if project_id:
            qs = qs.filter(project_id=project_id)
        return qs


class CredentialSetViewSet(viewsets.ModelViewSet):
    queryset = CredentialSet.objects.select_related('project').all()
    serializer_class = CredentialSetSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        qs = super().get_queryset()
        project_id = self.request.query_params.get('project')
        if project_id:
            qs = qs.filter(project_id=project_id)
        return qs
