# Optivexa Lead Hub

Internal lead management for Optivexa. Admins create users. There is no public signup.

## Requirements

- Node.js 24
- PostgreSQL 16 or 17 with the `pg_trgm` extension
- `pg_dump` and `pg_restore` on `PATH` for backups, or `PG_DUMP` and `PG_RESTORE` set to those executables

## Local run

Postgres must be reachable at `DATABASE_URL`.

```bash
npm install
copy .env.example .env
npx prisma migrate deploy
npm run dev
```

Set `AUTH_SECRET`, `BOOTSTRAP_ADMIN_EMAIL`, and `BOOTSTRAP_ADMIN_PASSWORD` in `.env` before starting. The bootstrap admin is created on first start.

Open http://127.0.0.1:3000 and sign in.

Start the worker in a second terminal so import and export jobs can run:

```bash
npm run worker
```

To clear local setup data and keep only the bootstrap admin:

```bash
npm run db:reset-production
```

## Checks

```bash
npm test
npm run lint
npm run test:e2e
```

## Render

1. Create a Blueprint from this repository, or point a Render Web Service and Background Worker at this folder.
2. Set `AUTH_URL` to the public `https://` origin Render assigns.
3. Set `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD`. The password must be at least 12 characters.
4. Deploy the web service and the worker. Both need the same `DATABASE_URL`.

`render.yaml` creates Postgres, runs `prisma migrate deploy`, starts the web app on Render's `PORT`, and starts the worker. The first successful web start creates the bootstrap admin.

Import and export files are stored in Postgres so the web service and worker can share them.

## Backups

Daily backups should run from the host scheduler.

```bash
npm run db:backup
```

Dumps land in `backups/`. Restore into the database named by `RESTORE_DATABASE_URL`, or `DATABASE_URL` if that is unset:

```bash
npm run db:restore -- backups/leadhub-YYYYMMDD.dump
```

`npm run db:restore-test` restores the latest dump into a temporary `leadhub_restore` database, checks the counts, then drops it.

On Render, use the managed Postgres backups and keep a copy of `AUTH_SECRET`.

## Docker

Docker Compose starts Postgres (with `pg_trgm`), the app, and the worker:

```bash
docker compose up --build
```

Set `AUTH_SECRET`, `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_EMAIL`, and `BOOTSTRAP_ADMIN_PASSWORD` in the environment or a `.env` file Compose can read. The app container runs `prisma migrate deploy` on start.

## Production notes

- Keep `AUTH_SECRET` private and unique.
- Serve the app behind HTTPS so session cookies stay secure.
- Run the worker beside the app. Imports and large exports do not finish without it.
- Point `AUTH_URL` at the public origin.
- Do not commit `.env`.
