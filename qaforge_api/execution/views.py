"""Views for execution app."""
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import permissions, status as http_status
from django.conf import settings
from pathlib import Path


class ArtifactServeView(APIView):
    """Serve artifact files (screenshots, logs) from local storage."""
    permission_classes = [permissions.AllowAny]

    def get(self, request, run_id, filename):
        artifact_dir = Path(settings.ARTIFACT_STORAGE_ROOT) / 'runs' / run_id
        filepath = artifact_dir / filename

        if not filepath.exists() or not filepath.is_file():
            return Response({'detail': 'Artifact not found.'}, status=http_status.HTTP_404_NOT_FOUND)

        # Security: ensure the resolved path is within the artifact root
        try:
            filepath.relative_to(Path(settings.ARTIFACT_STORAGE_ROOT))
        except ValueError:
            return Response({'detail': 'Forbidden.'}, status=http_status.HTTP_403_FORBIDDEN)

        from django.http import FileResponse
        return FileResponse(open(filepath, 'rb'), as_attachment=False)
