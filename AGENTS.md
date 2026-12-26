# zenread

A personal RSS reader: sign in with an emailed one-time code, subscribe to feed URLs, read articles in a three-column layout. It is an early prototype.

## Commands

```bash
./scripts/dev-setup.sh  # .env.local, Postgres + Mailpit in Docker, npm ci
npm run dev        # http://localhost:3000
npm run typecheck  # generates route types, then tsc
npm run lint
npm run build
npm test           # lib/**/*.test.ts with Node's test runner
```

Tests cover feed loading, parsing and sanitizing only. Verify other changes with `typecheck`, `lint`, `build` and by using the app.

Needs Node 22+ and Docker. `.env.example` holds working values for the local services.

To sign in during development, request a code at `/login` and read it with `curl -s http://localhost:8025/view/latest.txt` (Mailpit; web UI on port 8025). Postgres is on `localhost:5433`: `docker compose -f compose.dev.yml exec db psql -U zenread`.

## Stack

- Next.js 16 (App Router, Server Components, Server Actions, Turbopack), React 19
- Postgres via `pg` (no ORM), better-auth with the email OTP plugin, nodemailer over SMTP
- Deployed on Coolify from `docker-compose.yml` (standalone Next.js image from `Dockerfile`). Production Postgres is a separate Coolify database, reached through `DATABASE_URL` over the external `coolify` Docker network
- GitHub Actions (`.github/workflows/ci.yml`) checks pull requests and `main`, then asks Coolify to deploy `main`. A new required variable in `docker-compose.yml` also needs a value in its `stack` job
- Tailwind CSS 4 (configured in `app/globals.css`, there is no `tailwind.config`), shadcn/ui components on Radix
- `htmlparser2` (feeds), `sanitize-html` (article HTML), `he` (HTML entities), `date-fns`
- TypeScript 6, ESLint 9 (flat config)

## Layout

| Path | Contents |
| --- | --- |
| `app/(public)/` | `/login`, `/verify-otp` |
| `app/(authenticated)/channel/` | Reader: `/channel`, `/channel/[channelId]`, `/channel/[channelId]/[itemId]` |
| `app/manifest.ts`, `app/icon*.png`, `app/apple-icon.png` | Home-screen install. There is no `public/`; the Docker image would not include it |
| `actions.ts` | Server Actions: `addChannel`, `signOut`, `sendOtp`, `verifyOtp`, `navigate` |
| `lib/auth.ts` | better-auth setup, `getUserId`, the OTP email |
| `lib/db.ts` | Postgres pool |
| `db/schema.sql`, `instrumentation.ts` | Database schema, applied on server start |
| `lib/database.ts` | Reads and writes of the `channels` table |
| `lib/fetchUrl.ts` | `fetchUrl`: guarded requests to URLs from users and feeds |
| `lib/feed.ts` | `loadFeed`, `parseFeed`: RSS, Atom and RDF to one `Feed` type |
| `lib/sanitize.ts` | `sanitizeArticle`, `htmlToText` |
| `components/blocks/` | App components; `ReaderShell.tsx` is the reader layout, `feed.tsx` loads feeds for pages and formats their fields |
| `components/ui/` | shadcn components |

## How it works

- **Auth:** `sendOtp` emails a code (at most one a minute per address) and stores the address in the `zenread.otp.email` cookie; `verifyOtp` exchanges the code for a session, creating the user if new. Sessions are rows in Postgres. There is no auth API route: everything goes through Server Actions, which skip better-auth's rate limiter. `/channel` and the `[channelId]` layout redirect signed-out users to `/login`.
- **Data:** `channels(id, url, name, user_id, created_at)` plus `otp_cooldown` and better-auth's tables. Articles are not stored; feeds are fetched and parsed on every render.
- **Outgoing requests:** `fetchUrl` is the only way to request a URL that a user or feed supplied; never pass one to `fetch`. It connects only to the public address it checked, checks again on every redirect, and limits time (8 s in total), size (10 MB decompressed) and redirects. `ALLOW_PRIVATE_FEEDS=true` turns the address check off, for test feeds on localhost. Development only.
- **Feed HTML:** `Item.summary` and `Item.content` are unsafe HTML as the feed sent it. Pass them through `sanitizeArticle` or `htmlToText` when rendering.
- **Caching:** `getChannels` is cached per user with `unstable_cache` (tag `channels`); `addChannel` calls `updateTag`. The cache is kept in `.next/cache` and survives rebuilds, so changes made directly in the database do not show until it is deleted.
- **Database schema:** `db/schema.sql` runs on every server start and is retried until it succeeds, so requests wait while the database is down. Every statement must be safe to re-run (`IF NOT EXISTS`). Changing an existing table needs an `ALTER TABLE ... IF NOT EXISTS` style statement. Upgrading better-auth may require schema changes.
- **Authorization:** there is no Row Level Security. Every query on user data must filter by the signed-in user's id.

## Conventions

- Server Components by default; add `"use client"` only for interactivity.
- `cookies()` and `params` are async; await them.
- Import with the `@/` alias. Modules under test import each other as `./name.ts` instead, because Node runs them directly.
- Get the signed-in user with `await getUserId()` from `lib/auth`.
- Dark mode follows the OS setting (`prefers-color-scheme`); there is no theme switch. Use the colour tokens in `app/globals.css`, which meet WCAG AA in both themes.

## Known problems

Security:

- Sign-up is limited only by `ALLOWED_EMAILS`; without it, it is open, and nothing limits how many feeds a user adds or loads.
- `fetchUrl` cannot tell the server's own public address from any other, so services exposed there can be requested.

Bugs and gaps:

- Articles are addressed by their position in the feed, so URLs shift when the feed updates.
- There is no feed removal.

## Dependency limits

- `typescript` stays on 6.0: `typescript-eslint` does not support 7 yet.
- `eslint` stays on 9: plugins in `eslint-config-next` do not support 10 yet.
- `@types/node` follows the minimum Node version (22), not the newest release.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
