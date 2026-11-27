# Deployment: Supabase + Render + Vercel

```mermaid
flowchart LR
    U[Shoppers & staff] --> V["Vercel<br/>React frontend"]
    V -->|"HTTPS /api calls<br/>(VITE_API_URL)"| R["Render<br/>Django API + Gunicorn"]
    R --> S[("Supabase<br/>PostgreSQL")]
    R -.->|optional| ST[("Supabase Storage<br/>uploaded images")]
    R -->|server-side only| X[Xerin API]
```

| Part | Service | Config in this repo |
|---|---|---|
| Database | Supabase (PostgreSQL) | `DATABASE_URL` |
| Backend API | Render (Python web service) | [`render.yaml`](../render.yaml) |
| Frontend | Vercel (Vite static site) | [`frontend/vercel.json`](../frontend/vercel.json) |

Docker is **not** needed. Each service builds the code from GitHub on its own servers.

Deploy in this order, because each step needs a URL from the step before it.

---

## Step 1: Supabase (database)

1. Go to [supabase.com](https://supabase.com), sign in with GitHub and click **New project**.
2. Name it (for example `xerin-store`), choose the region closest to your users, and set a **database password**.
   Using only letters and digits avoids encoding issues. Save the password.
3. When the project is ready, click **Connect** at the top and choose **Session pooler**. Copy the URI:
   ```
   postgresql://postgres.<project-ref>:[YOUR-PASSWORD]@aws-0-<region>.pooler.supabase.com:5432/postgres
   ```
4. Replace `[YOUR-PASSWORD]` with your password and add `?sslmode=require` to the end. This is your `DATABASE_URL`.

> * Use the **Session pooler** (port 5432). The "Direct connection" is IPv6-only, and Render can't reach it.
>   The transaction pooler (port 6543) doesn't suit Django migrations.
> * If your password contains `@ # % / :`, percent-encode those characters (`@` → `%40`, `#` → `%23`).

You don't need to create tables. Render runs the migrations in step 2.

## Step 2: Render (backend)

1. Go to [render.com](https://render.com) and sign in with GitHub.
2. Click **New → Blueprint**, pick the `xerin-store-integration-lab` repository, and click **Apply**. Render reads
   `render.yaml` and creates the `xerin-store-api` web service.
3. Render asks for the values marked `sync: false`. For now, fill in:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | The Supabase URI from step 1 |
   | `ADMIN_PASSWORD` | A strong password for the admin dashboard |
   | `ADMIN_EMAIL` | Your email |
   | `CORS_ALLOWED_ORIGINS` | `https://placeholder.vercel.app` for now. You'll fix it in step 4 |
   | `CSRF_TRUSTED_ORIGINS` | Same as above |

   Leave the Xerin and `AWS_*` values empty for now if you don't have them yet.

4. Deploy. The build installs the packages, collects static files, creates the tables in Supabase and adds the
   sample products and the admin user.
5. When it shows **Live**, copy the URL, for example `https://xerin-store-api.onrender.com`. Check that
   `https://xerin-store-api.onrender.com/api/products/` returns JSON.
6. Set `PUBLIC_MEDIA_BASE_URL` to that same URL.

> The free Render plan sleeps after about 15 minutes without traffic. The first request after that takes up
> to a minute.

## Step 3: Vercel (frontend)

1. Go to [vercel.com](https://vercel.com), sign in with GitHub and click **Add New → Project**.
2. Import the `xerin-store-integration-lab` repository.
3. Set **Root Directory** to `frontend`. The framework (Vite), build command and output folder are detected
   from `vercel.json`.
4. Under **Environment Variables**, add:

   | Name | Value |
   |---|---|
   | `VITE_API_URL` | `https://xerin-store-api.onrender.com/api` (your Render URL + `/api`) |

5. Click **Deploy**. Copy the site URL, for example `https://xerin-store.vercel.app`.

> `VITE_API_URL` is baked in at build time. If you change it later, redeploy on Vercel.

## Step 4: Connect them

Back in **Render → xerin-store-api → Environment**, set:

| Variable | Value |
|---|---|
| `CORS_ALLOWED_ORIGINS` | `https://xerin-store.vercel.app` (your Vercel URL, no trailing slash) |
| `CSRF_TRUSTED_ORIGINS` | `https://xerin-store.vercel.app,https://xerin-store-api.onrender.com` |

Save. Render redeploys automatically. Then open your Vercel URL:

* `/` should show the store with its products.
* `/admin` should accept `admin` and your `ADMIN_PASSWORD`.
* `/integration` should open the Xerin dashboard.

## Step 5: Xerin credentials

In Render's environment, set `XERIN_API_KEY`, `XERIN_API_SECRET` and, if you have it, `XERIN_WEBHOOK_SECRET`.
After the redeploy, open `/integration` and click **Ping Xerin**.

For Xerin webhooks, register `https://xerin-store-api.onrender.com/api/webhooks/xerin/`, using the Workspace
`POST /webhooks` call.

## Optional: keep uploaded images (Supabase Storage)

Render's free disk is wiped on every deploy, so images **you upload** in the admin disappear after a redeploy.
The sample products use external image URLs and are not affected. To keep uploads permanently:

1. In Supabase, go to **Storage → New bucket**, name it `media` and make it **Public**.
2. Go to **Storage → Settings → S3 Connection**, then **New access key**. Copy the access key ID and secret.
3. In Render, set:

   | Variable | Value |
   |---|---|
   | `AWS_STORAGE_BUCKET_NAME` | `media` |
   | `AWS_S3_ENDPOINT_URL` | `https://<project-ref>.supabase.co/storage/v1/s3` |
   | `AWS_S3_REGION_NAME` | The region shown on that page, for example `eu-central-1` |
   | `AWS_S3_CUSTOM_DOMAIN` | `<project-ref>.supabase.co/storage/v1/object/public/media` |
   | `AWS_ACCESS_KEY_ID` | The access key ID |
   | `AWS_SECRET_ACCESS_KEY` | The secret access key |

New uploads then go to Supabase Storage and get permanent public URLs. Those URLs are also what gets sent to Xerin.

## Updating the site

Push to `main` on GitHub. Render and Vercel both redeploy automatically.

* Migrations run on every Render deploy.
* `seed_store` is safe to rerun. It adds sample products only when the catalog is empty, creates the admin only
  if it is missing, and never overwrites your edits.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Store loads but shows no products / network errors | `VITE_API_URL` is wrong or missing. Fix it and redeploy on Vercel. Check `CORS_ALLOWED_ORIGINS` exactly matches the Vercel URL |
| Render build fails at `migrate` | `DATABASE_URL` is wrong. Use the Session pooler URI with your real password and `?sslmode=require` |
| `DisallowedHost` / 400 from Render | Render adds its own hostname automatically. For a custom domain, add it to `DJANGO_ALLOWED_HOSTS` |
| Uploaded images vanish after a deploy | Configure Supabase Storage (above) |
| First request is very slow | The free Render plan is waking from sleep |
| Supabase "project paused" | Free projects pause after a week of inactivity. Restore it from the Supabase dashboard |

## Go-live checklist

- [ ] `DJANGO_DEBUG=false` (set by `render.yaml`) and a generated `DJANGO_SECRET_KEY`
- [ ] A strong `ADMIN_PASSWORD`. To change it later, use Render **Shell** → `python manage.py changepassword admin`
- [ ] `CORS_ALLOWED_ORIGINS` and `CSRF_TRUSTED_ORIGINS` contain only your domains
- [ ] Xerin key and secret set only in Render, never in Vercel or in git
- [ ] `GET /ping` passes in `/integration` before you push products
- [ ] Production Xerin calls enabled only on purpose (`XERIN_ENVIRONMENT=production` + `XERIN_ALLOW_PRODUCTION=true`)
- [ ] Supabase Storage configured if staff will upload images

## Alternative: Docker Compose on your own server

`docker-compose.yml` runs PostgreSQL, Gunicorn and Nginx on any server that has Docker. Use
`cp .env.example .env && docker compose up --build -d`, then open port 8080. You don't need it for the hosted
setup above.
