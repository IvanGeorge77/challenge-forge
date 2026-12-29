# ChallengeForge

[Deploy to Render with Neon and Clerk](DEPLOYMENT.md)

A React and Vite client with an Express 5 API, Clerk authentication, Prisma and PostgreSQL 15. Local checks used Node 24.

## Local setup

1. Install dependencies with `npm ci --prefix server` and `npm ci --prefix client`.
2. For a new checkout, copy `.env.example` to `server/.env` and set the Clerk keys for your application. Keep an existing configuration intact. The API runs from the server directory. A root-level environment file alone will not configure it.
3. In `client/.env`, set `VITE_CLERK_PUBLISHABLE_KEY` to the same public key. Keep the Clerk secret in the server environment. Vite proxies `/api` to port 3001 during development. For a separate production API set `VITE_API_URL` including the `/api` path, and set `CLIENT_URL` on the server to the browser origin.
4. Start Docker Desktop and run `docker compose up -d --wait postgres` from the project root, or use your own running PostgreSQL instance. The Compose configuration is for local development.
5. Run `npm --prefix server run db:generate`. For an empty development database, initialize tables with `npm --prefix server run db:deploy` after checking the database URL. This revision requires no changes to the existing schema.
6. Run `npm --prefix server run dev` and `npm --prefix client run dev` in separate terminals. Open [ChallengeForge](http://localhost:5173). Set your timezone in Profile. New accounts default to UTC.

[Health](http://localhost:3001/api/health) checks that Express responds. [Readiness](http://localhost:3001/api/ready) checks database access and the users table. If the API fails to start, check `docker compose ps` and the connection URL first.

The optional `npm --prefix server run db:seed` recreates challenges for the reserved demo identity `demo_user_001`. It does not create a Clerk login.

## Verification

From the project root, run the following commands.

```powershell
npm --prefix server run check
npm --prefix server run build
npm --prefix server test
npm --prefix client run build
```

The integration suite needs a disposable PostgreSQL database. In a separate PowerShell terminal, set `TEST_DATABASE_URL` to its connection string ending in `?schema=cf_test`. Do not use a shared or production database. The suite creates temporary users and replaces the demo fixtures in the test schema.

```powershell
$env:DATABASE_URL = $env:TEST_DATABASE_URL
npm --prefix server run db:deploy
npm --prefix server run test:db
```

## Data flow and rules

- Express authenticates requests once. Zod validates route inputs. Services own the database operations. The dashboard reads tasks, alerts, totals and upcoming challenges from a single repeatable-read snapshot.
- Calendar keys are UTC midnight representations of profile-local dates. The start date is inclusive and the end boundary is exclusive. The UI shows the last included date. Existing timestamps and previously generated reports are not rewritten.
- The first authenticated read after a day changes fills missing daily records through today and closes expired challenges. New tasks start on their creation day or the challenge start, whichever is later.
- Progress mutations lock the account row in a PostgreSQL transaction. Daily statistics and distinct completion dates determine totals. This can correct inflated scores when activity is recalculated. Recalculation reads the account's history, so benchmark it before deploying for accounts with large histories.
- One mandatory completion counts toward the global streak. All mandatory tasks must be complete for a challenge streak. An unfinished current day keeps yesterday's run alive. A grace day covers yesterday when all mandatory tasks were missed. It preserves the challenge streak without awarding a perfect day.
- Each challenge awards 15 points at seven consecutive days and 50 at thirty, once per threshold. Each non-overlapping run of seven perfect days adds 10. A completed challenge adds 25. Undo recalculates eligibility. Reports show task points separately from account bonuses.
- Archiving stops daily tracking and keeps activity history. Deleting a task removes its historical instances and recalculates progress. A challenge must retain at least one task.
