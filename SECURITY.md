# Security

## Reporting a vulnerability

Please **do not open a public issue** for security problems. Contact the maintainer privately through
[GitHub](https://github.com/NewtonjoshuaS) and include steps to reproduce. You will get a reply as soon as
possible.

## Handling Xerin credentials

* The Xerin API key and secret are set **only** as server environment variables (`XERIN_API_KEY`,
  `XERIN_API_SECRET`). They are never sent to the browser, returned by any API or written to logs, where they
  are redacted.
* If a secret leaks, disconnect the store in Xerin (**Integrations**) and register it again. Xerin rotates the
  credentials. Then update the environment variables and restart the backend.
* Webhooks are accepted only with a valid HMAC-SHA256 signature made with `XERIN_WEBHOOK_SECRET`.

## Built-in protections

The controls are listed in [docs/ARCHITECTURE.md#security-model](docs/ARCHITECTURE.md#security-model). In short:

* Staff-only token auth for admin and integration APIs
* Hashed passwords
* Login throttling
* A CORS allowlist
* Row locking at checkout
* Upload validation
* No stack traces in API responses
* An allowlist-only Xerin workspace
* Production Xerin calls blocked unless explicitly enabled

## Deployment basics

Use `DJANGO_DEBUG=false` and a unique `DJANGO_SECRET_KEY`, and change the default admin password. Serve
everything over HTTPS. See the checklist in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md#checklist).
