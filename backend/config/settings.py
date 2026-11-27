"""Django settings for the Xerin Store Integration Lab.

All secrets come from environment variables. PostgreSQL is used when
DATABASE_URL (or POSTGRES_* vars) are set; SQLite is the zero-config fallback
for local development and tests.
"""
import os
from pathlib import Path
from urllib.parse import parse_qsl, unquote, urlparse

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR.parent / ".env")


def env_bool(name, default=False):
    return os.getenv(name, str(default)).lower() in ("1", "true", "yes", "on")


SECRET_KEY = os.getenv("DJANGO_SECRET_KEY", "dev-insecure-change-me")
DEBUG = env_bool("DJANGO_DEBUG", True)
ALLOWED_HOSTS = [h.strip() for h in os.getenv("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1").split(",") if h.strip()]
# Render sets RENDER_EXTERNAL_HOSTNAME (e.g. xerin-store-api.onrender.com) automatically.
if os.getenv("RENDER_EXTERNAL_HOSTNAME"):
    ALLOWED_HOSTS.append(os.environ["RENDER_EXTERNAL_HOSTNAME"])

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
    "whitenoise.middleware.WhiteNoiseMiddleware",  # serves /static (Django admin CSS) in production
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

def parse_database_url(url):
    """Turn a postgres:// URL into a Django DATABASES entry.

    Supports Supabase / Render style URLs, e.g.
    postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require
    Query parameters (sslmode, ...) become connection OPTIONS; user and password are URL-decoded so
    passwords containing @ # % etc. work when percent-encoded.
    """
    u = urlparse(url)
    return {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": unquote(u.path.lstrip("/")), "USER": unquote(u.username or ""), "PASSWORD": unquote(u.password or ""),
        "HOST": u.hostname, "PORT": u.port or 5432,
        "OPTIONS": dict(parse_qsl(u.query)),
        "CONN_MAX_AGE": int(os.getenv("DB_CONN_MAX_AGE", "60")),
        "CONN_HEALTH_CHECKS": True,
    }


_db_url = os.getenv("DATABASE_URL", "")
if _db_url.startswith("postgres"):
    DATABASES = {"default": parse_database_url(_db_url)}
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

# Uploaded files: local disk by default. Hosts like Render wipe the disk on each deploy, so in production
# set the S3 variables below to store uploads in Supabase Storage (or any S3-compatible bucket).
USE_S3_MEDIA = bool(os.getenv("AWS_STORAGE_BUCKET_NAME"))
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedStaticFilesStorage"},
}
if USE_S3_MEDIA:
    STORAGES["default"] = {"BACKEND": "storages.backends.s3.S3Storage"}
    AWS_ACCESS_KEY_ID = os.getenv("AWS_ACCESS_KEY_ID", "")
    AWS_SECRET_ACCESS_KEY = os.getenv("AWS_SECRET_ACCESS_KEY", "")
    AWS_STORAGE_BUCKET_NAME = os.environ["AWS_STORAGE_BUCKET_NAME"]
    AWS_S3_ENDPOINT_URL = os.getenv("AWS_S3_ENDPOINT_URL") or None  # https://<ref>.supabase.co/storage/v1/s3
    AWS_S3_REGION_NAME = os.getenv("AWS_S3_REGION_NAME") or None
    # Public URL prefix, e.g. <ref>.supabase.co/storage/v1/object/public/<bucket>
    AWS_S3_CUSTOM_DOMAIN = os.getenv("AWS_S3_CUSTOM_DOMAIN") or None
    AWS_S3_ADDRESSING_STYLE = "path"
    AWS_S3_SIGNATURE_VERSION = "s3v4"
    AWS_QUERYSTRING_AUTH = False  # product images are public
    AWS_DEFAULT_ACL = None
    AWS_S3_FILE_OVERWRITE = False
# Serve local /media through Django when not using S3 (fine for small stores; use S3 for durability).
SERVE_MEDIA = env_bool("SERVE_MEDIA", True) and not USE_S3_MEDIA
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

CORS_ALLOWED_ORIGINS = [o.strip() for o in os.getenv("CORS_ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()]
CSRF_TRUSTED_ORIGINS = [o.strip() for o in os.getenv("CSRF_TRUSTED_ORIGINS", "").split(",") if o.strip()]

if not DEBUG:
    # Behind Render's / Vercel's HTTPS proxy.
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_CONTENT_TYPE_NOSNIFF = True
    if SECRET_KEY == "dev-insecure-change-me":
        raise RuntimeError("Set DJANGO_SECRET_KEY when DJANGO_DEBUG is false.")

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
