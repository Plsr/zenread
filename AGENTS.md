# zenread

A personal RSS reader: sign in with an emailed one-time code, subscribe to feed URLs, read articles in a three-column layout. It is an early prototype.

## Commands

```bash
npm install
npm run dev        # http://localhost:3000
npm run typecheck  # generates route types, then tsc
npm run lint
npm run build
```

There are no tests. Verify changes with `typecheck`, `lint`, `build` and by using the app.

Needs Node 22+ and `.env.local` with the two variables in `.env.example` (from the Supabase project's API settings).

## Stack

- Next.js 16 (App Router, Server Components, Server Actions, Turbopack), React 19
- Supabase: email OTP auth and Postgres, via `@supabase/ssr`
- Tailwind CSS 4 (configured in `app/globals.css`, there is no `tailwind.config`), shadcn/ui components on Radix
- `fast-xml-parser` (feeds), `he` (HTML entities), `date-fns`
- TypeScript 6, ESLint 9 (flat config)

## Layout

| Path | Contents |
| --- | --- |
| `app/(public)/` | `/login`, `/verify-otp` |
| `app/(authenticated)/channel/` | Reader: `/channel`, `/channel/[channelId]`, `/channel/[channelId]/[itemId]` |
| `actions.ts` | Server Actions: `addChannel`, `sendOtp`, `verifyOtp`, `navigate` |
| `proxy.ts`, `lib/supabase-middleware.ts` | Refreshes the Supabase session on each request |
| `lib/supabase.ts` | Server-side Supabase client |
| `lib/database.ts` | Reads and writes of the `channels` table |
| `lib/util/normalizeRssFeed.ts` | Maps parsed RSS/Atom to one shape (only the article page uses it) |
| `components/blocks/` | App components |
| `components/ui/` | shadcn components |

## How it works

- **Auth:** `sendOtp` emails a code and stores the address in the `zenread.otp.email` cookie; `verifyOtp` exchanges the code for a session. Only the `[channelId]` layout redirects signed-out users to `/login`. `/channel` itself shows an empty list.
- **Data:** one table, `channels(id, url, name, user_id, created_at)`. Articles are not stored; feeds are fetched and parsed on every render.
- **Caching:** `getChannels` is cached per user with `unstable_cache` (tag `channels`); `addChannel` calls `updateTag`. The cache is kept in `.next/cache` and survives rebuilds, so changes made directly in the database do not show until it is deleted. `fetch` is uncached by default.
- **Database schema:** not in this repo (no migrations). `database.types.ts` is generated; after a schema change run `npx supabase gen types typescript --project-id <id> > database.types.ts`.
- **Row Level Security:** the code does not filter by user and does not set `user_id` on insert. It depends on RLS policies and a column default in the Supabase project, neither of which can be checked from this repo.

## Conventions

- Server Components by default; add `"use client"` only for interactivity.
- `cookies()` and `params` are async; await them.
- Import with the `@/` alias.
- Create a new Supabase client per request with `await supabaseServerClient()`.
- Dark styles are keyed on a `.dark` class, which nothing sets yet.

## Known problems

Security:

- Feed HTML is rendered unsanitized (`components/blocks/ItemContent.tsx`), so a malicious feed can run script in the reader's session.
- `addChannel` fetches any URL from the server (SSRF).

Bugs and gaps:

- A feed with exactly one item crashes (the parser returns an object, not an array).
- Atom support is partial: `application/atom+xml` is rejected, and links, summaries and dates are not mapped (XML attributes are ignored).
- Articles are addressed by their position in the feed, so URLs shift when the feed updates; an unknown position crashes the page.
- A feed that fails to load or parse is not handled.
- The Refresh button, feed search, and unread count ("3") are placeholders. There is no sign-out or feed removal.
- The "Add new Site" dialog still has shadcn's "Are you absolutely sure?" placeholder text, and page titles say "Create Next App".
- `lib/channels.ts` and `lib/network.ts` are unused.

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
