# Deploy ChallengeForge

The [Render Blueprint](render.yaml) creates a static site and a free Node web service. PostgreSQL and Clerk are separate. Use a fresh Neon database for the first deployment. The migration creates tables and does not copy your local records.

## 1. Prepare the services

1. Create a [Neon project](https://console.neon.tech/). Select a region near your API. Copy the **direct** PostgreSQL connection string including its TLS settings. Use the direct endpoint for Prisma migrations. This single-instance configuration also uses it at runtime.
2. In [Clerk](https://dashboard.clerk.com/), select the same application and instance for both keys. For a public launch, follow [Clerk's production setup](https://clerk.com/docs/guides/development/deployment/production), including your custom domain, DNS and any OAuth credentials. Use development keys only for a test deployment. The app serves sign-in at `/sign-in`, sign-up at `/sign-up` and signed-in users at `/dashboard`.
3. Review and push the project to GitHub, including the migrations, lockfiles, Blueprint and workflow. Keep real environment files out of Git. Enable GitHub Actions and check both jobs on the deployment branch.

## 2. Create the Render Blueprint

In the [Render dashboard](https://dashboard.render.com/), choose **New → Blueprint**, connect the repository and select the branch containing `render.yaml`. Review service names and pricing before applying. Set each prompted value in Render. The example files are reference sheets, not files to commit with real values.

| Service | Key | Value |
| --- | --- | --- |
| API | DATABASE_URL | Neon direct URL |
| API | CLERK_SECRET_KEY | Clerk secret key, server only |
| API | CLERK_PUBLISHABLE_KEY | Clerk publishable key |
| API | CLIENT_URL | HTTPS frontend origin, e.g. `https://challengeforge.onrender.com` |
| Static site | VITE_CLERK_PUBLISHABLE_KEY | Same publishable key as the API |
| Static site | VITE_API_URL | HTTPS API URL including `/api`, e.g. `https://challengeforge-api.onrender.com/api` |

Render assigns the actual hostnames. If unknown during setup, use the intended URLs, then replace them with the assigned URLs before testing. Update each service under **Environment**. Rebuild the static site whenever a Vite value changes. Restart the API after changing its environment. Keep the frontend origin free of paths and the API base free of a trailing slash. The Blueprint sets Node 24 and production mode on the API. Render supplies the port.

The static site rewrites `/*` to `/index.html` for React Router. The browser calls the API hostname directly. CORS permits one exact frontend origin. Clerk authenticates protected routes independently of CORS.

## 3. Database lifecycle

**Empty database:** The API runs `npm run db:deploy` before starting. On a restart Prisma skips applied migrations. The [free web service](https://render.com/docs/free) can sleep when idle. For always-on production, choose a paid plan and move `npm run db:deploy` into [preDeployCommand](https://render.com/docs/blueprint-spec), with `npm start` as the start command.

**Existing tables created by db push:** Before the first deploy, back up the database and verify the target. If it has no migration history and matches this initial schema exactly, [baseline it](https://www.prisma.io/docs/orm/prisma-migrate/workflows/baselining) once. From the server directory with DATABASE_URL pointing at that database, run `npm run db:diff`. Only for this initial revision, after reviewing the SQL and confirming zero differences, run `npx prisma migrate resolve --applied 0_init`. Stop if the schemas differ or there is already migration history. Never mark the migration applied on an empty database.

**Future schema changes:** Generate and review migrations with `npm run db:migrate -- --name descriptive_name` in server against a development database. Commit schema and SQL together. Keep changes compatible with the previous API until rollout completes. Avoid db push, reset, and demo seeds in production. A code rollback does not undo applied SQL.

## 4. Verify the release

- Open the API host at `/api/health` and `/api/ready`. Expect HTTP 200 from both. Readiness checks the users table. For a migration failure check Render logs before retrying.
- In a signed-out browser, `/api/daily` should return 401. Open the frontend, sign in, create a challenge, complete a task and refresh `/dashboard`. Check the score, undo, and sign out.
- For failed API calls, compare the browser origin with CLIENT_URL and check VITE_API_URL ends in `/api`. If the frontend returns HTML for an API call, correct the static site's API URL and rebuild.
- [GitHub Actions](.github/workflows/checks.yml) builds both apps, type-checks the API and tests, applies migrations on disposable PostgreSQL 15, checks schema drift and runs both test suites. No deployment secrets are required. Render uses `checksPass` for automatic deploys after the initial setup.
