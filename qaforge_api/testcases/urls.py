"""URL routing for testcases app."""
from rest_framework.routers import DefaultRouter
from .views import TestCaseViewSet, GenerationJobViewSet

router = DefaultRouter()
router.register(r'test-cases', TestCaseViewSet, basename='testcase')
router.register(r'generation-jobs', GenerationJobViewSet, basename='generationjob')

urlpatterns = router.urls
