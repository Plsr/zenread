# zenread

A personal RSS reader: sign in with an emailed one-time code, subscribe to sites or feeds, read articles in a three-column layout. It is an early prototype.

## Commands

```bash
./scripts/dev-setup.sh  # .env.local, Postgres + Mailpit in Docker, npm ci
npm run dev        # http://localhost:3000
npm run typecheck  # generates route types, then tsc
npm run lint
npm run build
npm test           # lib/**/*.test.ts with Node's test runner
```

Tests cover feed loading, parsing and sanitizing, and how articles are identified. Verify other changes with `typecheck`, `lint`, `build` and by using the app.

Needs Node 22+ and Docker. `.env.example` holds working values for the local services.

To sign in during development, request a code at `/login` and read it with `curl -s http://localhost:8025/view/latest.txt` (Mailpit; web UI on port 8025). Postgres is on `localhost:5433`: `docker compose -f compose.dev.yml exec db psql -U zenread`.

## Checking the live site

Agents have their own ordinary account on the production app, for checking a feature after a deploy. The repository is public, so keep the address of the site and of the inbox out of it.

- Request a code at `/login` for the inbox named "zenread agent" and read it with the AgentMail connector (`list_inboxes`, then `list_messages`). It expires after 5 minutes, and a new one can be requested once a minute. Without the connector, ask the user to connect AgentMail; never use their own inbox or account.
- The site's host must be allowed in the network settings of the agent's environment. If you do not know the address, ask the user.
- Change only the agent's own data and keep its feeds few: feeds and articles are shared with real users.
- Sign out when done. A session otherwise lasts 30 days.
- The address must stay in `ALLOWED_EMAILS`, and the account must not become an admin. The inbox accepts mail only from the sender in `EMAIL_FROM`, so a new sender must also be added to its allow list.

## Stack

- Next.js 16 (App Router, Server Components, Server Actions, Turbopack), React 19
- Postgres via `pg` (no ORM), better-auth with the email OTP plugin, nodemailer over SMTP
- Deployed on Coolify from `docker-compose.yml` (standalone Next.js image from `Dockerfile`). Production Postgres is a separate Coolify database, reached through `DATABASE_URL` over the external `coolify` Docker network
- GitHub Actions (`.github/workflows/ci.yml`) checks pull requests and `main`, then asks Coolify to deploy `main`. A new required variable in `docker-compose.yml` also needs a value in its `stack` job
- Tailwind CSS 4 (configured in `app/globals.css`, there is no `tailwind.config`)
- UI SDK (`@ui-sdk/react`) for behaviour: dialogs, menus, the switch and scrollbars. It has no styles of its own; ours are in `components/ui/dialog.tsx`, `components/ui/scroll-area.tsx`, `OptionsMenu.tsx` and `FeedsList.tsx`. Before using it, read `node_modules/@ui-sdk/react/docs/llms.txt`, then only the pages you need

## Simplicity

This code was once more than a third longer. Keep it small:

- Read and write data where the page or action needs it: page → `server/*.ts` → SQL. No layers, no wrappers with a single use, and no function that only passes its arguments on.
- Before adding a file, a prop or an option, look for something to remove. Three similar lines are better than an early abstraction.
- Model alternatives as a union with a `kind`, never as several optional fields or booleans, and handle it with a `switch`. ESLint checks that every kind is handled.
- No `any`, no `as`, no `!`. Check what comes from outside, then let the types carry it.
- Let errors rise. Only `toResult` (`actions.ts`), `attempt` (`components/ui/form.tsx`) and code that can do something about an error may catch it.
- `eslint.config.mjs` limits complexity and length. Split what is too large by what it does; do not raise a limit or disable a rule to get through.

## Layout

| Folder | Holds |
| --- | --- |
| `app/` | Pages and routes. They call functions from `server/` and pass the data on as props |
| `actions.ts` | All Server Actions: read the form, call one function from `server/`, revalidate, redirect |
| `server/` | What needs the database, the session or background work: one file per subject, with its SQL in it. It is the only way to the data, and checks who is signed in. `components/` and `lib/` must not import it (ESLint checks this) |
| `lib/` | Helpers without database or session, and `types.ts`, the shapes that pages and components see. Only `lib/web/fetchUrl.ts` and `lib/feeds/load.ts` use the network |
| `components/blocks/`, `components/ui/` | Components of the app, and general ones |

- **SQL** is written in place with the tagged templates of `server/db.ts`. Values become parameters. `fragment` holds a reusable piece, `when` an optional one, `transaction` passes on its own `sql`, and `only` takes the row of a query that always has one. Conditions that several queries share are in `server/access.ts`.
- **Errors for the user** are thrown as `UserError` (`lib/errors.ts`), in the words the user reads. Every action returns a `Result`: `{ ok: true, data }` or `{ ok: false, error }`. Any other error is logged, and the user reads "That did not work. Try again".
- **Forms and buttons** use `ActionForm`, `ConfirmDialog` or `useAction` (`components/ui/form.tsx`), which hold the pending state and the error. Buttons are never `disabled` while pending, since that drops the keyboard focus: `Button` has `pending`.
- Pages get names with their fallback, formatted dates and sanitized HTML. Components never get database rows.
- There is no `public/`: the Docker image would not include it. Icons go in `app/`.

## How it works

- **Auth:** `sendCode` (`server/auth.ts`) emails a code (at most one a minute per address) and stores the address in the `zenread.otp.email` cookie; `verifyOtp` exchanges the code for a session, creating the user if new. Sessions are rows in Postgres. There is no auth API route: everything on the web goes through Server Actions, which skip better-auth's rate limiter. Every page needs the check itself, since layouts do not run again when a link is followed: calling a function from `server/` does it, and pages without data call `requireSignIn()`.
- **Waitlist:** `/waitlist` stores addresses in `waitlist` (`server/waitlist.ts`), without checking that they belong to the visitor, and sends nothing. It gives no access: an address can sign in if it is in `ALLOWED_EMAILS` or in the table `allowed_emails`, where `letIn` puts it. The form must answer the same for an address that is already listed.
- **Back office:** `/admin` is for users whose `user.role` is `admin`. Everything it calls in `server/` must be wrapped in `adminOnly` (`server/auth.ts`), which reads the role from the database on each request and answers "not found" to others. No code sets a role: the first admin is made with SQL (README), and better-auth must keep `input: false` for it.
- **Data:** `feeds` and `items` are stored once and shared by all users. `channels` is a user's subscription to a feed, unique per user and URL; a trigger sets its `feed_id` and creates the feed. `item_states` holds read and saved times per user; an article is unread without a `read_at`. Plus `otp_cooldown`, `rate_limits` and better-auth's tables.
- **Refreshing:** a loop in the app process looks for due feeds (`next_fetch_at`) every minute and writes `heartbeat`. Feeds are due hourly, failing ones less often (up to a day). `claimFeed` reserves a feed, so several processes can run at once. Pages only read the database. A feed counts as broken (`server/channels.ts`) after three failures in a row and three hours without success.
- **Icons:** `loadIcons` (`server/icons.ts`) looks for the icon of a feed's website (`feeds.site_url`) once the feed is added, again after 90 days, or after a week if there was none. The refresh loop and `addChannel` call it. Icons are stored in `feeds` and served by `/feed-icon/<channel id>`, so that sites do not see who reads them. They are files from strangers, SVGs included: keep the response headers of that route.
- **Moved feeds:** when permanent redirects have led to the same address for a day without a failure, `moveFeed` follows them. Articles stay only if the address is the same apart from `https` or `www.`. They never go over to any other address, even on the same host, since a feed could plant articles that way; read and saved states do, and `start_channels` then decides about articles the old feed did not have.
- **Read state:** changed only by Server Actions, never while rendering: links are prefetched, and feed images can point at our URLs. `start_channels` (SQL) marks all but the newest 5 articles as read for a new subscription. It runs from a trigger on `channels` and from `storeFeed` (`server/feeds.ts`), because articles may arrive before or after the subscription; `channels.started` says it is done. With `user_settings.show_counts` off, no unread number may appear anywhere.
- **Undoing "Mark all as read":** `undoMarkAllRead` finds the articles by their `read_at`, so nothing else is stored. Those that already had a row in `item_states` get one microsecond more; the rows of the others are deleted again, because any row keeps an article from being hidden for its age. The browser offers the undo until another list is opened (`KeptLists.tsx`).
- **Lists:** a `listId` in an address is `all`, `folder-<id>`, the id of a subscription, or `saved`. `parseList` (`lib/list.ts`) turns it into the union `List`, and `getList` (`server/articles.ts`) returns the union `ListView`. Lists are sorted by `sort_at`, never by `published_at`, and load 100 articles at a time. The browser keeps what it already shows: `mergeRows` adds each new answer of the server, so articles read under "Unread only" stay until the reader leaves the list.
- **Quiet feeds:** two settings per subscription, both off by default. `channels.in_all` leaves a feed out of All. `hide_after_days` hides unread articles by age: `hidden` in `server/access.ts` is the one condition for this and for muted words. Hidden articles are never deleted or marked read, unread counts leave them out, and every list says how many it hides. A `listId` ending in `-hidden` includes them.
- **Muted words:** `mutes` holds a user's words, for all feeds or one (`channel_id`). `muted_ids` (SQL) finds their articles in the user's feeds through `items.search_vector`, so nothing is stored per article. Use it only through `getMutedIds` (`server/mutes.ts`): it runs once per request and, like the search, through `limiter` (`server/db.ts`), so that one account cannot take the database connections of everybody. It throws a `BusyError` when that takes too long; show it instead of a list with the wrong articles. Saved articles are never hidden, and the search still finds muted ones. A word reaches SQL only as text through `phraseto_tsquery`, never as a pattern. In texts over 10,000 bytes the index can lose the positions of words, so phrases are also looked up literally there. `words` (SQL) decides what a word is, for articles and mutes alike: changing it means making both generated columns again.
- **Buttons of the open article:** they are below its row in the list (`EntryActions`). `ArticleBar`, below the article, has them on small screens, where the list is hidden, and whenever no element is marked `data-entry`, because the article is not in the list. A row marked `data-next` is what "Next" opens. Changes go to the list through `report` (`lib/keptLists.ts`), since the server only sends its first page again.
- **Shortcuts:** `Shortcuts.tsx` presses the buttons and links that are on the page, found by id or `data-action`. A new key also goes into `ShortcutKeys.tsx`. They must stay switchable (`user_settings.shortcuts`), since single letters clash with screen readers and voice control.
- **Folders:** one level, one per feed (`channels.folder_id`). Deleting a folder keeps its feeds; an empty folder stays until it is deleted. Feeds are dragged into and out of folders in `SidebarFeeds.tsx`, which shows the move (`lib/moveFeed.ts`) before the server answers. Dragging is an extra: "Move to folder" in the feed's menu must keep doing the same for keyboards and touch.
- **Saved articles:** `item_states.saved_at`. They outlive the subscription and the feed's own list, so single articles are looked up with `accessible` in `server/access.ts` (followed or saved), not through `channels`. Clean-up must lock the feed row before it checks for saved articles, because `lockForSaving` locks it too.
- **Highlights and notes:** `highlights` holds passages (`quote`) and notes on whole articles (empty `quote`). Adding one also saves the article. Rows have their own copy of the title and link and no foreign key on `item_id`, so they outlive the article; never delete them in a clean-up. `position` counts the characters before the quote without whitespace, and `findQuote` (`lib/articleText.ts`) looks for the quote nearest to it; if the article no longer has it, it is listed below. They are drawn with the CSS Custom Highlight API (`::highlight` in `app/globals.css`), so the article's HTML stays as it is. An account can have 2 MB of them (`server/highlights.ts`). Phone apps do not get them.
- **Selecting text:** a page can neither move nor see the menu a phone shows for selected text. On touch screens `useChosenText` therefore ends the browser's selection and shows the passage with our own handles and pop-over (`TextPopover`). With a mouse the browser's selection stays. Check changes on a real iPhone.
- **Articles:** identified within a feed by its own id, then link, then title and date, plus the text if those are not enough (`itemGuids`). An id that differs only in a trailing `#<number>` is the same article if link and date match (the BBC does this); any other new id is a new article. Articles are updated in place, so `items.id` in URLs is permanent. Articles are deleted 90 days after they left the feed (`left_at`), or earlier if more than 1,000 are stored; the last 100, saved ones and any still in the feed stay. Feeds nobody follows are dropped unless someone saved an article.
- **Search:** at most two run at once and one per user, each for at most 3 seconds (`server/search.ts`), so searches cannot hold up other pages. They cover followed feeds and saved articles, also hidden ones. `items.search_vector` is generated from the title and `search_text`, the first 100,000 characters of the article's text, or from the excerpt if that is empty. Set `search_text` to null whenever `content` changes; `indexItems` in the refresh loop fills it in within a minute. Words match from their beginning, without stemming. `words` (SQL) separates what Postgres would index as one word. Queries in scripts without spaces, and names such as C++, use the index only to preselect and are then compared literally.
- **Storage:** `storeFeed` keeps at most 5 MB of articles per feed, not counting saved ones that left it: it deletes the oldest that left the feed, never one that is still listed, since that would come back as unread. If the feed's answer alone is larger, or the database is above `MAX_DATABASE_MB` (`isDatabaseFull`), new articles are left out, `feeds.left_out` says why, and the ETag is dropped so that they get another chance. An account can save 100 MB (`lockForSaving`), and saved articles are never deleted for space; once everyone who saved an article is over that, updates that make it longer are ignored. Whatever else stores article text must check `isDatabaseFull` and count in `SIZE` (`server/access.ts`).
- **Limits:** `claim` in `server/db.ts` uses up an attempt in the `rate_limits` table; the refresh loop deletes what has expired. Visitors who are not signed in are told apart by the last `X-Forwarded-For` entry (`lib/visitor.ts`). The limit of 200 feeds per account is a trigger on `channels` (SQLSTATE `ZR001`), and `server/channels.ts` relies on that code.
- **Phone apps:** `/api/greader` has only the calls that Newsboat and Capy Reader make, which also cover what NetNewsWire needs to read and sync, but not to add, rename or move feeds. It accepts app passwords and never the web session, and an app password opens nothing else. The token an app gets is derived from the password, only its hash is stored, and deleting the row ends both. Apps treat articles missing from the unread ids as read, so the reading list includes feeds outside All; `hidden` applies as on the web. A feed's id is `channels.id`. Each account gets one request at a time (`server/greader.ts`), and sanitizing pauses in between, so that apps cannot slow down everyone else. Stars beyond the limit of saved articles (`lockForSaving`) are dropped with an OK, because Capy Reader repeats failed ones forever.
- **Outgoing requests:** `fetchUrl` is the only way to request a URL that a user or feed supplied; never pass one to `fetch`. It connects only to the public address it checked, checks again on every redirect, and limits time (8 s in total), size (10 MB decompressed) and redirects. Ask other people's servers as rarely as the feature allows, and say in the pull request how often that is. `ALLOW_PRIVATE_FEEDS=true` turns the address check off, for test feeds on localhost. Development only.
- **Adding a feed:** `addChannel` accepts a site or feed address, with or without `https://`. A page that advertises one feed subscribes to it. For several it returns them as `choices`, and the form submits the chosen URL to `addChannel` again.
- **OPML:** the action `importOpml` adds feeds row by row, so a bad entry stops nothing, and the background refresh loads their articles. New feeds go into the outermost folder the file names; feeds the user already has are not moved.
- **Feed HTML:** `Item.summary`, `Item.content` and the `items.content` column are unsafe HTML as the feed sent it. They must pass through `sanitizeArticle` or `htmlToText` before they leave `server/`; `getArticle` does it for articles.
- **Teasers:** feeds do not say whether they send whole articles, so `findTeaser` (`lib/feeds/teaser.ts`) guesses from the text: a "Read more" link or "…" at the end, or under 400 characters. The last could be a short post, so its note under the article only says "may be". Nothing is stored or fetched.
- **Caching:** nothing is cached between requests. Actions that change what pages show call `revalidatePath("/", "layout")` to clear the browser's copy.
- **Visited lists:** the browser keeps every list that was open (`lib/keptLists.ts`, in memory only) and shows it at once on the next visit, from `channel/(list)/loading.tsx`, while the server sends it again. So whatever the reader changes must reach the kept lists too: pass every change of an article to `report`. Everything else that decides what lists contain, such as settings and muted words, belongs in `listsVersion` (`getSidebar`); lists kept under another version, or for another user, are never shown.
- **Database schema:** `server/schema.sql` runs on every server start and is retried until it succeeds, so requests wait while the database is down. Every statement must be safe to re-run (`IF NOT EXISTS`). Changing an existing table needs an `ALTER TABLE ... IF NOT EXISTS` style statement. Upgrading better-auth may require schema changes.
- **Authorization:** there is no Row Level Security. The check is in `server/`: what pages, routes and actions call is wrapped in `signedIn` (`server/auth.ts`), which signs in and adds the user's id as the first argument. Functions that take a `userId` are for other files in `server/`, such as the phone apps' API, which signs in with app passwords. ESLint keeps `requireUser`, `signedIn`, `adminOnly` and the database out of `app/` and `actions.ts`, so no user id is at hand there; never make one from a request. A new function in `server/` that a page calls and that touches user data must use `signedIn` or `requireUser`; what other people's data is shown or changed by must use `adminOnly`. Every query on user data must filter by the signed-in user's id; queries on `feeds` and `items` must go through that user's `channels` or `item_states`.

## Conventions

- Modules under test import each other as `./name.ts`, not with the `@/` alias, because Node runs them directly.
- Dark mode follows the OS setting (`prefers-color-scheme`); there is no theme switch. Use the colour tokens in `app/globals.css`, which meet WCAG AA in both themes.
- The app looks like ink on paper: a flat sheet (`sheet-flat` in `app/globals.css`) lies on a desk (`bg-desk`), without gradients or shadows. Only dialogs and menus have a shadow (`sheet`, `shadow-sheet`), since they lie above it; the small one on selected text has just a shadow, no line (`TextPopover`). What is read is set in Literata (`font-serif`), controls in Inter. `mark`, ballpoint blue, is only for what is unread, open, saved or switched on, for links and quotes in articles, and for the handles of selected text. `marker`, yellow, is only for highlights.
- Columns and pages that scroll use `ScrollArea` (`components/ui/scroll-area.tsx`), which draws its scrollbar over the content, so keep the last 12px at the edge free of buttons.
- Emails look like the app, but mail programs know neither its CSS nor its fonts. `lib/emails.ts` therefore repeats the colours of `app/globals.css`; change both together. Mails load nothing from the web, and always have a plain text version too.
- Dialogs render into the body (`components/ui/dialog.tsx`), because the feeds are a popover on small screens and hide everything inside them when they close.

## Known problems

Security:

- Without `ALLOWED_EMAILS`, sign-up is open to everyone.
- `fetchUrl` cannot tell the server's own public address from any other, so services exposed there can be requested.

## Dependency limits

- `typescript` stays on 6.0: `typescript-eslint` does not support 7 yet.
- `@ui-sdk/react` and `@ui-sdk/core` are in beta and may change with any release, so both are pinned to the same exact version. After an update, check dialogs, menus, the switch and scrollbars by hand.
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
