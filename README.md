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

## Amazon Amplify

This app uses current AWS Amplify (the `aws amplifygen3` commands), not classic Amplify Hosting. Amplify Hosting supports Next.js through version 15. This app is Next.js 16.5.3, which current Amplify supports.

Amplify hosts the Next.js app. It does not run the pg-boss worker, and it does not keep a long-running process. Imports and large exports stay queued until a worker is running against the same database.

Keep the existing `DATABASE_URL` connection. Do not switch this app to Amplify managed Postgres. That database signs in with short-lived IAM tokens, and Lead Hub connects with Prisma and a password URL.

Amplify request bodies cannot exceed 6 MB. On Amplify, import files are limited to 5 MB. Local and Docker runs still allow 20 MB.

The local database is not used by Amplify. Deploying does not change the leads already stored on this machine. To copy those leads to AWS, dump the local database and restore that dump into the Amplify Postgres database.

### What you need

- An AWS account
- AWS CLI v2 with the `aws amplifygen3` command
- Node.js 24
- A PostgreSQL 16 or 17 database that Amplify can reach, with permission to create the `pg_trgm` extension
- A place to run `npm run worker`, such as Amazon ECS or an EC2 instance

Install the AWS CLI from [Installing or updating the latest version of the AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html). Then sign in:

```powershell
aws login
aws sts get-caller-identity
aws amplifygen3 help
```

If you use IAM Identity Center, run `aws sso login` instead of `aws login`.

### 1. Create Postgres

Create an Amazon RDS for PostgreSQL 17 database named `leadhub`.

- Put it in the same AWS Region you will use for Amplify.
- Require SSL.
- Allow the Amplify app and the worker to connect on port 5432.
- If the database has no public endpoint, connect the Amplify environment to that VPC with a network connector before the first deploy. The build also needs that connection, because the Amplify build runs `prisma migrate deploy`.

Build the connection string:

```text
postgresql://USER:PASSWORD@HOST:5432/leadhub?schema=public&sslmode=require
```

Use a preview database and a production database if you will deploy both environments.

### 2. Create the Amplify app

From `D:\DD\leadhub`:

```powershell
aws amplifygen3 create --app optivexa-lead-hub
```

`amplify.jsonc` is already in this folder. The build installs dependencies, generates Prisma Client, applies migrations, and writes the Amplify output to `.amplify`.

### 3. Set environment variables

Set these on `production`. Repeat them on `preview` with the preview database and preview URL.

```powershell
aws amplifygen3 var set DATABASE_URL --secret --env production
aws amplifygen3 var set AUTH_SECRET --secret --env production
aws amplifygen3 var set BOOTSTRAP_ADMIN_PASSWORD --secret --env production
aws amplifygen3 var set AUTH_URL https://YOUR-AMPLIFY-URL --env production
aws amplifygen3 var set BOOTSTRAP_ADMIN_NAME "Optivexa Admin" --env production
aws amplifygen3 var set BOOTSTRAP_ADMIN_EMAIL admin@your-domain.com --env production
aws amplifygen3 var set MAX_IMPORT_BYTES 5242880 --env production
aws amplifygen3 var set NEXT_PUBLIC_MAX_IMPORT_BYTES 5242880 --env production
```

Each `--secret` command asks for the value and hides what you type.

- `AUTH_SECRET` must be a long random string. Keep a copy.
- `BOOTSTRAP_ADMIN_PASSWORD` must be at least 12 characters.
- `AUTH_URL` is the public `https://` origin. After the first deploy, set it to the URL Amplify prints, then deploy again.
- The first successful start creates the bootstrap admin. After that, change the password in the app.

### 4. Deploy

Uncommitted files can be deployed from this folder with the CLI. A Git deploy only includes what is committed and pushed.

```powershell
aws amplifygen3 deploy --env production
```

Open the URL the command prints. Then check `https://YOUR-AMPLIFY-URL/api/health`. It should return `{"ok":true}`.

Sign in with the bootstrap admin.

To deploy from GitHub instead, commit and push this repository, including `amplify.jsonc`, then connect it:

```powershell
aws amplifygen3 app edit --git https://github.com/Vipin2507/Lead-Hub.git --git-branch main
```

After that, a push to `main` deploys production.

### 5. Run the worker

Amplify cannot run `npm run worker`. Start that command on a host that can reach the same `DATABASE_URL`. The worker needs Node.js 24, this repository, and:

```powershell
npm ci
$env:DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/leadhub?schema=public&sslmode=require"
npm run worker
```

Until the worker is running, the rest of the app works, but a committed import stays `QUEUED` and an export over 250 rows stays unfinished.

The Docker worker image is the `worker` target in `Dockerfile` if you want to run it on ECS.

### Amplify limits that affect Lead Hub

- Server requests time out after 60 seconds. Middleware, including `src/proxy.ts`, times out after 10 seconds.
- Upload requests cannot exceed 6 MB.
- Amplify builds and runs the app on Node.js 24.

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
