"""URL routing for generation app."""
from django.urls import path
from .views import GenerateFromJiraView, GenerateFromDiffView, LLMProvidersView, LLMConfigView, InspectPageView

urlpatterns = [
    path('generation/from-jira/', GenerateFromJiraView.as_view(), name='generate-from-jira'),
    path('generation/from-diff/', GenerateFromDiffView.as_view(), name='generate-from-diff'),
    path('generation/llm-providers/', LLMProvidersView.as_view(), name='llm-providers'),
    path('generation/llm-config/', LLMConfigView.as_view(), name='llm-config'),
    path('generation/inspect-page/', InspectPageView.as_view(), name='inspect-page'),
]
