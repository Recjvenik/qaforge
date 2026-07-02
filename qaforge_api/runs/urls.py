"""URL routing for runs app."""
from rest_framework.routers import DefaultRouter
from .views import TestRunViewSet, TestRunResultViewSet

router = DefaultRouter()
router.register(r'runs', TestRunViewSet, basename='testrun')
router.register(r'run-results', TestRunResultViewSet, basename='testrunresult')

urlpatterns = router.urls
