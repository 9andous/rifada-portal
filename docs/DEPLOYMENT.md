# Deployment guide (for DevOps)

This guide covers running the supervision portal in production. The app is a single Next.js 16
server with a PostgreSQL 16 database and a local folder for uploaded files. It must sit behind a
TLS reverse proxy (Caddy is assumed below).

Read this whole page before the first deployment. The section «Before go-live» lists things that are
not finished yet.

## 1. What you deploy

| Part | Notes |
|---|---|
| App image | Built from the `Dockerfile` in this repo. Runs as the unprivileged `node` user (uid 1000) on port 3000. Applies pending database migrations on start (`prisma migrate deploy`), then runs `next start`. |
| PostgreSQL 16 | Any managed or self-hosted instance. `docker-compose.yml` has a `db` service you can use. |
| File storage | One persistent folder mounted at `STORAGE_DIR` (default `/app/storage`). It holds every uploaded attachment, template and image. **It must be writable by uid 1000.** |
| Reverse proxy | Caddy (or similar) terminating TLS and forwarding to `127.0.0.1:3000`. |

Run **one** app instance. Rate limits are kept in memory, so several instances would each have
their own limits. Move them to a shared store before you scale out.

## 2. Build the image from a clean checkout

Build from a fresh `git clone` of `main` on the build machine or in CI, never from a developer's
working copy. `.dockerignore` keeps `.env*` files and private material out of the build, and a clean
clone makes sure no stray local files end up in the image either.

```bash
git clone <repo-url> rifada-portal && cd rifada-portal
docker build --pull -t rifada-portal:<version> .
```

`--pull` fetches the current `node:24-bookworm-slim` base so OS and OpenSSL security updates are
included. For reproducible builds, pin the base image by digest (`FROM node:24-bookworm-slim@sha256:…`)
and update the pin with Renovate or Dependabot.

## 3. Environment variables

Create the production `.env` on the server only. **Generate every secret fresh for production. Never
reuse a value from a developer machine, from `.env.example`, or from any earlier image.**

| Variable | Value |
|---|---|
| `DATABASE_URL` | `postgresql://<user>:<password>@<host>:5432/rifada`. Use a letters-and-digits password (`openssl rand -hex 24`): characters such as `@ / : #` break the URL. Keep the database on a private network; for a database on another host add `?sslmode=require`. |
| `BETTER_AUTH_SECRET` | A long random string: `openssl rand -base64 48` |
| `BETTER_AUTH_URL` | The public URL, **must start with `https://`** (for example `https://portal.example.gov.sa`). Session cookies are marked `Secure` only when this is https. |
| `SEAL_PRIVATE_KEY` | Ed25519 key for electronic seals: `npm run seal:keygen` (run it on a trusted machine and paste the output). **Back it up safely.** Losing or replacing it makes every sealed document fail verification. |
| `STORAGE_DIR` | `/app/storage` (the mounted volume) |
| `NODE_ENV` | `production` (already set in the image) |
| `TRUSTED_PROXY_HOPS` | `0` with one Caddy in front. Add 1 for each extra proxy or load balancer in front of Caddy. |
| `SEED_ADMIN_USERNAME`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_NAME` | Only needed once, for the first seed (step 6). Remove them from the server's `.env` afterwards. |

Do **not** set `DEV_USERS_PASSWORD` or `TEST_DATABASE_URL` in production.

Recommendations:
- Give the app a database role that can only read and write the app's tables. Run migrations with
  the owner role. Today the image runs migrations itself on start, so until that is split into a
  separate step the app role needs to own the schema.
- `docker-compose.yml` passes the server's whole `.env` into the app container, so the production
  `.env` should hold only the variables above (plus `POSTGRES_*` for the bundled `db` service).
- Running migrations as a separate one-off job, and adding a container health check, are
  recommended before go-live.

## 4. Reverse proxy (Caddy)

The app must be reachable **only** through the proxy. `docker-compose.yml` binds the app to
`127.0.0.1:3000` for this reason. If you use another layout, make sure port 3000 is not reachable
from outside, including through Docker's own port publishing, which bypasses host firewalls such as
`ufw`.

Caddy must **replace** any `X-Forwarded-For` header the client sends with the real client address.
Login and upload rate limits and the audit log rely on it. Caddy does this by default as long as
`trusted_proxies` is **not** set. Example:

```caddy
portal.example.gov.sa {
    encode zstd gzip
    request_body {
        max_size 30MB
    }
    reverse_proxy 127.0.0.1:3000 {
        header_up X-Forwarded-For {remote_host}
        # Server-sent events (live notifications) need streaming.
        flush_interval -1
    }
}
```

The app already sends HSTS, `X-Frame-Options`, `nosniff` and `Referrer-Policy` headers.

## 5. Start with Docker Compose (one host)

```bash
# .env next to docker-compose.yml, filled in as in step 3, plus POSTGRES_USER / POSTGRES_PASSWORD / POSTGRES_DB for the db service
mkdir -p storage && sudo chown 1000:1000 storage
docker compose --profile app up -d --build
```

The app container applies database migrations every time it starts.

## 6. First start only: reference data and the first super admin

Run the baseline seed **once**, against the production database:

```bash
docker compose run --rm app npx prisma db seed
```

This loads the taxonomy, statuses and attachment types, and creates the first super admin from
`SEED_ADMIN_*`. That account must choose a new password at first login. Then remove `SEED_ADMIN_*`
from the server's `.env`.

**Never run these against production:** `db:seed:dev-users`, `db:seed:dev-templates`,
`db:seed:showcase`, `db:seed:rich-demo` (demo data; each refuses `NODE_ENV=production`) and
**`db:reset`, which drops the whole database** and has no production guard of its own.
(`db:seed:descriptions` only fills empty programme descriptions and is safe.)

## 7. Backups

Back up all three together, on a schedule, and test a restore:
1. The PostgreSQL database.
2. The `STORAGE_DIR` folder (the database only holds keys pointing into it).
3. The production `.env`, above all `SEAL_PRIVATE_KEY` and `BETTER_AUTH_SECRET`. Keep it in a
   secrets vault, not next to the database backup.

## 8. Operations

- **Health check:** `GET /` returns 200 when the app is up.
- **Logs:** the app logs to stdout and stderr.
- **Locked-out user:** a super admin can reset passwords from the admin screens. As a last resort,
  run `docker compose run --rm app npm run user:reset-password -- <username>` on the server. It prints
  a one-time temporary password and ends that user's sessions. Do not run it where the terminal
  output is recorded.
- **Updates:** build a new image from `main`, then `docker compose --profile app up -d`. Migrations
  run on start, so back up the database first.

## 9. Before go-live (not finished yet)

Agree these with the project owner. They are known gaps, not deployment mistakes:

1. **No email delivery.** Password-reset and other emails are not sent in production yet
   (`src/server/services/email`). Users who forget their password must ask a super admin. An SMTP
   or provider integration is needed before public launch.
2. **No virus scanning of uploads.** Files are checked for type, size and content signature only
   (`src/server/uploads/scanner.ts` is a placeholder).
3. **National Access (Nafath) sign-in is a mock.** It is switched off in production builds; the
   real integration has not been built.
4. **Content-Security-Policy is report-only.** It is sent as `Content-Security-Policy-Report-Only`
   and should be enforced once a nonce or hash policy has been tested.
5. **Single instance only** (in-memory rate limits; see section 1).
6. **Independent security test.** An internal code review was done on 2026-11-29 and its findings
   were fixed. An independent penetration test before go-live is still recommended.

Report security problems privately as described in [SECURITY.md](../SECURITY.md).
