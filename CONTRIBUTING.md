# Contributing

This guide covers how to work on the project. Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) first for how the
pieces fit together.

## Setup

Requirements: Python 3.12+ and Node 20+.

```bash
cp .env.example .env

cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_store
python manage.py runserver 8000

cd ../frontend
npm install
npm run dev            # http://localhost:5173, proxies /api and /media to :8000
```

## Before opening a pull request

```bash
cd backend && pytest -q          # all tests must pass
cd frontend && npm test          # cart unit tests
cd frontend && npm run build     # type-check + production build must succeed
```

## Where things go

| Change | Location |
|---|---|
| New store or admin API | The matching app in `backend/apps/` (views, serializers, urls) plus a test in `backend/tests/` |
| Model change | Edit `models.py`, then run `python manage.py makemigrations` and commit the migration |
| New Xerin operation | A method in `apps/integrations/xerin/client.py`, the endpoint in `xerin/endpoints.py`, a MOCK test |
| New page | `frontend/src/pages/<area>/`, with its route registered in `frontend/src/App.tsx` |
| API calls from React | Use `services/api.ts` (Axios with the token) inside TanStack Query hooks |
| Settings or secrets | Read from env vars in `config/settings.py` and document them in `.env.example` |

## Rules for the Xerin integration

These rules keep the integration honest and safe:

1. **Follow the official docs.** Add only endpoints that appear in the Xerin Universal Commerce API docs, and
   note anything you had to assume in [docs/XERIN_INTEGRATION.md](docs/XERIN_INTEGRATION.md).
2. **Never fake success.** A result is `PASSED` only when Xerin returned 2xx. Simulated checks must use mode `MOCK`.
3. **Keep secrets server-side.** Never return keys, secrets or tokens from an API, and never put them in frontend
   code or in git. New sensitive fields go into `SENSITIVE_KEYS` in `client.py` so they are redacted in logs.
4. **No open proxy.** The workspace can call only allowlisted paths. Don't add a way to call arbitrary URLs.
5. **Local first.** A Xerin failure must never block or roll back a local store action.
6. **Tests never touch the network.** Patch `requests.request` in tests.

## Code style

* **Python:** follow PEP 8, keep lines ≤ 120 characters, and keep views thin, with logic in serializers or
  modules such as `sync.py`.
* **TypeScript:** strict mode, shared types in `src/types`, Tailwind classes plus the shared component classes
  in `index.css`.
* **Money:** use `Decimal` in Python and never floats for stored amounts. The UI formats with `lib/format.ts`.

## Commits

* Make one logical change per commit.
* Write a short subject in the imperative mood ("Add product status check"), then a body that explains **what**
  changed and **why**.
* Never commit `.env`, credentials, `db.sqlite3`, `media/`, `node_modules/` or `dist/`. They are already in
  `.gitignore`.
