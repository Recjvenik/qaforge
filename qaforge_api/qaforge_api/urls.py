"""
URL configuration for qaforge_api project.
"""
from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', include('projects.urls')),
    path('api/', include('testcases.urls')),
    path('api/', include('runs.urls')),
    path('api/', include('generation.urls')),
    path('api/', include('execution.urls')),
] + static(settings.STATIC_URL, document_root=settings.STATIC_ROOT if hasattr(settings, 'STATIC_ROOT') else None)
