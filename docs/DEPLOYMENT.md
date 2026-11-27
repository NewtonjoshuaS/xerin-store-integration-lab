# Deployment

There are two supported ways to run the project in production:

1. **Docker Compose** on one server. PostgreSQL, Gunicorn and Nginx all run together.
2. **Managed services.** The frontend goes on Vercel, the backend on Render or Railway, and the database on Supabase.

> **Read "Before going live" first.** A few settings must be in place before real customers use the store.

## Option 1: Docker Compose (one server)

```bash
cp .env.example .env      # set DJANGO_SECRET_KEY, DJANGO_DEBUG=false, POSTGRES_PASSWORD, ADMIN_PASSWORD, ...
docker compose up --build -d
# open http://<server>:8080
```

| Container | What it does |
|---|---|
| `db` | PostgreSQL 16, with data in the `pgdata` volume |
| `backend` | Runs `migrate`, `collectstatic` and `seed_store`, then Gunicorn on :8000 as a non-root user |
| `web` | Nginx on :80 (published as 8080). Serves the SPA, `/media` and `/static`, and proxies `/api` and `/django-admin` |

Put HTTPS in front of it with a reverse proxy or a load balancer, such as Caddy, Traefik or a cloud load balancer.

## Option 2: Vercel + Render + Supabase

```mermaid
flowchart LR
    U[Shopper / Admin] --> V["Vercel<br/>React SPA"]
    V -->|"/api, /media rewrites"| R["Render / Railway<br/>Django + Gunicorn"]
    R --> S[("Supabase<br/>PostgreSQL")]
    R -->|server-side only| X[Xerin API]
```

### 1. Database (Supabase)

1. Create a Supabase project and set a database password. Using only letters and digits avoids URL-encoding
   problems.
2. Open **Connect** and copy the **Session pooler** connection string (port 5432). Don't use the direct
   connection, because it is IPv6-only and many hosts can't reach it. Don't use the transaction pooler on 6543,
   because it doesn't suit Django migrations.
3. That string becomes the backend's `DATABASE_URL`.

### 2. Backend (Render or Railway)

| Setting | Value |
|---|---|
| Root directory | `backend` |
| Build command | `pip install -r requirements.txt && python manage.py migrate && python manage.py seed_store` |
| Start command | `gunicorn config.wsgi:application --bind 0.0.0.0:$PORT` |

Environment variables:

```
DJANGO_SECRET_KEY=<long random string>
DJANGO_DEBUG=false
DJANGO_ALLOWED_HOSTS=<your-backend>.onrender.com
CORS_ALLOWED_ORIGINS=https://<your-frontend>.vercel.app
DATABASE_URL=postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres
ADMIN_USERNAME=admin
ADMIN_PASSWORD=<strong password>
XERIN_BASE_URL=https://api.xerinmarketplace.com/api-hub/v1/integrations
XERIN_API_KEY=<from Xerin>
XERIN_API_SECRET=<from Xerin>
XERIN_WEBHOOK_SECRET=<from Xerin>
PUBLIC_MEDIA_BASE_URL=https://<your-backend>.onrender.com
```

### 3. Frontend (Vercel)

| Setting | Value |
|---|---|
| Root directory | `frontend` |
| Framework preset | Vite |
| Build command | `npm run build` |
| Output directory | `dist` |

The SPA calls `/api` on its own domain. Add a `frontend/vercel.json` so Vercel forwards API and media requests to
the backend and serves `index.html` for client routes such as `/admin`:

```json
{
  "rewrites": [
    { "source": "/api/:path*", "destination": "https://<your-backend>.onrender.com/api/:path*" },
    { "source": "/media/:path*", "destination": "https://<your-backend>.onrender.com/media/:path*" },
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

You can call the backend directly instead by setting `VITE_API_URL=https://<your-backend>.onrender.com/api` in
Vercel. `CORS_ALLOWED_ORIGINS` must then include the Vercel domain.

## Before going live

These are the current gaps for the managed-services setup. They are tracked as remaining work:

| Gap | Impact | Fix |
|---|---|---|
| `DATABASE_URL` parsing ignores query parameters such as `?sslmode=require` and doesn't URL-decode the password | SSL can't be forced through the URL, and passwords with `@ # %` break | Parse the query string into `OPTIONS` and `unquote` the password in `config/settings.py` |
| Django serves `/media` only when `DEBUG=true` | Product images return 404 on Render/Railway | Serve media through whitenoise, a CDN, or object storage (Supabase Storage / S3 via `django-storages`) |
| Render/Railway disks are wiped on every deploy | Uploaded images disappear | Use object storage for uploads |
| `seed_store` runs on every deploy | It creates sample products and the admin user if they are missing | Remove it from the build command after the first deploy |

The Docker Compose option has none of the media problems, because Nginx serves `/media` from a persistent volume.

## Checklist

- [ ] `DJANGO_DEBUG=false` and a unique `DJANGO_SECRET_KEY`
- [ ] The default admin password changed (`python manage.py changepassword admin`)
- [ ] `DJANGO_ALLOWED_HOSTS` and `CORS_ALLOWED_ORIGINS` limited to your domains
- [ ] HTTPS everywhere
- [ ] Xerin key and secret set only as server environment variables, never in the frontend or in git
- [ ] `GET /ping` passes in `/integration` before you push products
- [ ] Production Xerin calls enabled only on purpose (`XERIN_ENVIRONMENT=production` + `XERIN_ALLOW_PRODUCTION=true`)
- [ ] Database backups enabled. Note that free Supabase projects pause after a period of inactivity
