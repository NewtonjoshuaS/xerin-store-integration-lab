"""Django settings for the Xerin Store Integration Lab.

All secrets come from environment variables. PostgreSQL is used when
DATABASE_URL (or POSTGRES_* vars) are set; SQLite is the zero-config fallback
for local development and tests.
"""
import os
from pathlib import Path
from urllib.parse import urlparse

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR.parent / ".env")


def env_bool(name, default=False):
    return os.getenv(name, str(default)).lower() in ("1", "true", "yes", "on")


SECRET_KEY = os.getenv("DJANGO_SECRET_KEY", "dev-insecure-change-me")
DEBUG = env_bool("DJANGO_DEBUG", True)
ALLOWED_HOSTS = [h.strip() for h in os.getenv("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1").split(",") if h.strip()]

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "rest_framework.authtoken",
    "corsheaders",
    "apps.catalog",
    "apps.orders",
    "apps.integrations",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"
TEMPLATES = [{
    "BACKEND": "django.template.backends.django.DjangoTemplates",
    "DIRS": [],
    "APP_DIRS": True,
    "OPTIONS": {"context_processors": [
        "django.template.context_processors.request",
        "django.contrib.auth.context_processors.auth",
        "django.contrib.messages.context_processors.messages",
    ]},
}]
WSGI_APPLICATION = "config.wsgi.application"

_db_url = os.getenv("DATABASE_URL", "")
if _db_url.startswith("postgres"):
    u = urlparse(_db_url)
    DATABASES = {"default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": u.path.lstrip("/"), "USER": u.username, "PASSWORD": u.password,
        "HOST": u.hostname, "PORT": u.port or 5432,
    }}
else:
    DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": BASE_DIR / "db.sqlite3"}}

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
]

LANGUAGE_CODE = "en-us"
TIME_ZONE = "Africa/Dar_es_Salaam"
USE_I18N = True
USE_TZ = True

STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

CORS_ALLOWED_ORIGINS = [o.strip() for o in os.getenv("CORS_ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()]

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["rest_framework.authentication.TokenAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.AllowAny"],
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
    ],
    "DEFAULT_THROTTLE_RATES": {"anon": os.getenv("THROTTLE_ANON", "300/min"), "user": os.getenv("THROTTLE_USER", "1000/min"), "login": "10/min"},
    "EXCEPTION_HANDLER": "config.exceptions.safe_exception_handler",
    "DEFAULT_PAGINATION_CLASS": "rest_framework.pagination.PageNumberPagination",
    "PAGE_SIZE": 24,
}

DATA_UPLOAD_MAX_MEMORY_SIZE = 10 * 1024 * 1024
MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024

# ---- Xerin Market integration (all values UNVERIFIED until official docs are confirmed) ----
# Xerin Universal Commerce API v1 (official docs supplied by Xerin; see docs/XERIN_INTEGRATION.md)
XERIN = {
    "BASE_URL": os.getenv("XERIN_BASE_URL", "").rstrip("/"),
    # Primary auth: per-store API key + secret sent as X-API-Key / X-API-Secret headers.
    "API_KEY": os.getenv("XERIN_API_KEY", ""),
    "API_SECRET": os.getenv("XERIN_API_SECRET", ""),
    # Optional partner auth: OAuth 2.0 client credentials (token path is not given in the docs).
    "CLIENT_ID": os.getenv("XERIN_CLIENT_ID", ""),
    "CLIENT_SECRET": os.getenv("XERIN_CLIENT_SECRET", ""),
    "TOKEN_PATH": os.getenv("XERIN_TOKEN_PATH", "/oauth/token"),
    "WEBHOOK_SECRET": os.getenv("XERIN_WEBHOOK_SECRET", ""),
    "WEBHOOK_SIGNATURE_HEADER": os.getenv("XERIN_WEBHOOK_SIGNATURE_HEADER", "X-Xerin-Signature"),
    "ENVIRONMENT": os.getenv("XERIN_ENVIRONMENT", "sandbox"),
    "ALLOW_PRODUCTION": env_bool("XERIN_ALLOW_PRODUCTION", False),
    "CURRENCY": os.getenv("XERIN_CURRENCY", "TZS"),
    # Public origin of this backend, used to turn uploaded images into absolute URLs Xerin can fetch.
    "PUBLIC_MEDIA_BASE_URL": os.getenv("PUBLIC_MEDIA_BASE_URL", "").rstrip("/"),
    "TIMEOUT": float(os.getenv("XERIN_TIMEOUT", "15")),
}

LOGGING = {
    "version": 1,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "root": {"handlers": ["console"], "level": "INFO"},
}
