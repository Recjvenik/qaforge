"""URL routing for execution app."""
from django.urls import path
from .views import ArtifactServeView

urlpatterns = [
    path('artifacts/<str:run_id>/<str:filename>', ArtifactServeView.as_view(), name='artifact-serve'),
]
