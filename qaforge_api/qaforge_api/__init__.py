"""
__init__.py — load Celery app when Django starts so shared_task works.
"""
from .celery import app as celery_app

__all__ = ('celery_app',)
