"""
Django settings for qaforge_api project.
"""

from pathlib import Path
from decouple import config, Csv

BASE_DIR = Path(__file__).resolve().parent.parent

SECRET_KEY = config('SECRET_KEY', default='django-insecure-dev-only-key')
DEBUG = config('DEBUG', default=True, cast=bool)
ALLOWED_HOSTS = config('ALLOWED_HOSTS', default='localhost,127.0.0.1', cast=Csv())

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    # Third-party
    'rest_framework',
    'corsheaders',
    'channels',
    # QAForge apps
    'projects',
    'testcases',
    'runs',
    'generation',
    'execution',
]

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'qaforge_api.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'qaforge_api.wsgi.application'
ASGI_APPLICATION = 'qaforge_api.asgi.application'

# Database — SQLite
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': BASE_DIR / 'db.sqlite3',
    }
}

# Password validation
AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator'},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]

LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'UTC'
USE_I18N = True
USE_TZ = True

STATIC_URL = 'static/'
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# CORS
CORS_ALLOWED_ORIGINS = [
    config('FRONTEND_URL', default='http://localhost:5173'),
]
CORS_ALLOW_CREDENTIALS = True

# Django REST Framework
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': [
        'rest_framework.authentication.SessionAuthentication',
        'rest_framework.authentication.BasicAuthentication',
    ],
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.IsAuthenticated',
    ],
    'DEFAULT_PAGINATION_CLASS': 'rest_framework.pagination.PageNumberPagination',
    'PAGE_SIZE': 50,
}

# Celery
CELERY_BROKER_URL = config('CELERY_BROKER_URL', default='redis://localhost:6379/0')
CELERY_RESULT_BACKEND = config('CELERY_RESULT_BACKEND', default='redis://localhost:6379/0')
CELERY_TASK_ALWAYS_EAGER = config('CELERY_TASK_ALWAYS_EAGER', default=False, cast=bool)
CELERY_ACCEPT_CONTENT = ['json']
CELERY_TASK_SERIALIZER = 'json'
CELERY_RESULT_SERIALIZER = 'json'
CELERY_TIMEZONE = 'UTC'

# ── LLM Provider Configuration ────────────────────────────────────────────────
# Choose your LLM provider. Options:
#   anthropic    — Claude (default)
#   openai       — GPT-4o, GPT-4-turbo, GPT-3.5-turbo
#   gemini       — Google Gemini 1.5 Pro/Flash (free tier available)
#   groq         — Llama 3 / Mixtral via Groq (generous free tier, very fast)
#   ollama       — Local models via Ollama (free, no API key)
#   openai_compat — Any OpenAI-compatible endpoint (Together AI, Fireworks, etc.)
LLM_PROVIDER = config('LLM_PROVIDER', default='anthropic')
LLM_MODEL = config('LLM_MODEL', default='')
LLM_API_KEY = config('LLM_API_KEY', default='')
LLM_BASE_URL = config('LLM_BASE_URL', default='')  # for ollama / openai_compat

# Backwards-compatible Anthropic key (used if LLM_PROVIDER=anthropic and LLM_API_KEY not set)
ANTHROPIC_API_KEY = config('ANTHROPIC_API_KEY', default='')

# Resolved LLM config dict (used by llm_client.py)
LLM_CONFIG: dict = {
    'api_key': LLM_API_KEY or ANTHROPIC_API_KEY,
    'model': LLM_MODEL or None,
    'base_url': LLM_BASE_URL or None,
}

# Jira
JIRA_BASE_URL = config('JIRA_BASE_URL', default='')
JIRA_USER_EMAIL = config('JIRA_USER_EMAIL', default='')
JIRA_API_TOKEN = config('JIRA_API_TOKEN', default='')

# Fallbacks for Page Inspector and test execution
APP_BASE_URL = config('QF_APP_BASE_URL', default='https://deb.careers360.de')
ADMIN_USERNAME = config('QF_ADMIN_USERNAME', default='himanshu.meshram@careers360.com')
ADMIN_PASSWORD = config('QF_ADMIN_PASSWORD', default='admin@123')




# Encryption key for credential sets
SECRET_ENCRYPTION_KEY = config('SECRET_ENCRYPTION_KEY', default='')

# Artifact storage (local filesystem)
ARTIFACT_STORAGE_ROOT = config('ARTIFACT_STORAGE_ROOT', default=str(BASE_DIR / 'artifacts'))

# Channels
CHANNEL_LAYERS = {
    'default': {
        'BACKEND': 'channels.layers.InMemoryChannelLayer',
    },
}
