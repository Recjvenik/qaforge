"""URL routing for projects app."""
from rest_framework.routers import DefaultRouter
from .views import ProjectViewSet, EnvironmentViewSet, CredentialSetViewSet

router = DefaultRouter()
router.register(r'projects', ProjectViewSet, basename='project')
router.register(r'environments', EnvironmentViewSet, basename='environment')
router.register(r'credential-sets', CredentialSetViewSet, basename='credentialset')

urlpatterns = router.urls
