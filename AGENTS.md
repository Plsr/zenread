# zenread

A personal RSS reader: sign in with an emailed one-time code, subscribe to sites or feeds, read articles in a three-column layout. It is an early prototype.

## Commands

```bash
./scripts/dev-setup.sh  # .env.local, Postgres + Mailpit in Docker, npm ci
npm run dev        # http://localhost:3000
npm run typecheck  # generates route types, then tsc
npm run lint
npm run build
npm test           # {data,lib}/**/*.test.ts and lint/**/*.test.mjs with Node's test runner
```

Tests cover feed loading, parsing and sanitizing, how articles are identified, and the lint rules for the data layer. Verify other changes with `typecheck`, `lint`, `build` and by using the app.

Needs Node 22+ and Docker. `.env.example` holds working values for the local services.

To sign in during development, request a code at `/login` and read it with `curl -s http://localhost:8025/view/latest.txt` (Mailpit; web UI on port 8025). Postgres is on `localhost:5433`: `docker compose -f compose.dev.yml exec db psql -U zenread`.

## Checking the live site

Agents have their own ordinary account on the production app, for checking a feature after a deploy. The repository is public, so keep the address of the site and of the inbox out of it.

- Request a code at `/login` for the inbox named "zenread agent" and read it with the AgentMail connector (`list_inboxes`, then `list_messages`). It expires after 5 minutes, and a new one can be requested once a minute. Without the connector, ask the user to connect AgentMail; never use their own inbox or account.
- The site's host must be allowed in the network settings of the agent's environment. If you do not know the address, ask the user.
- Change only the agent's own data and keep its feeds few: feeds and articles are shared with real users.
- Sign out when done. A session otherwise lasts 30 days.
- The address must stay in `ALLOWED_EMAILS`. The inbox accepts mail only from the sender in `EMAIL_FROM`, so a new sender must also be added to its allow list.

## Stack

- Next.js 16 (App Router, Server Components, Server Actions, Turbopack), React 19
- Postgres via `pg` (no ORM), better-auth with the email OTP plugin, nodemailer over SMTP
- Deployed on Coolify from `docker-compose.yml` (standalone Next.js image from `Dockerfile`). Production Postgres is a separate Coolify database, reached through `DATABASE_URL` over the external `coolify` Docker network
- GitHub Actions (`.github/workflows/ci.yml`) checks pull requests and `main`, then asks Coolify to deploy `main`. A new required variable in `docker-compose.yml` also needs a value in its `stack` job
- Tailwind CSS 4 (configured in `app/globals.css`, there is no `tailwind.config`)
- UI SDK (`@ui-sdk/react`) for behaviour: dialogs, menus, the switch and scrollbars. It has no styles of its own; ours are in `components/ui/dialog.tsx`, `components/ui/scroll-area.tsx`, `OptionsMenu.tsx` and `ItemsList.tsx`. Before using it, read `node_modules/@ui-sdk/react/docs/llms.txt`, then only the pages you need

## Layout

- `actions.ts` in the root holds all Server Actions.
- `data/` is the data layer, see below. `lib/` holds helpers and must not import from `data/`.
- App components are in `components/blocks/`, general ones (first copied from shadcn/ui) in `components/ui/`.
- There is no `public/`: the Docker image would not include it. Icons go in `app/`.

## Data layer

Pages, layouts, components and `actions.ts` are the presentation layer. They get data only through `data/`, which holds nothing but these three folders:

| Folder | Holds | May import |
| --- | --- | --- |
| `data/services/*.service.ts` | One service for each page, layout and route (`pages/`), each action (`actions/`) and `instrumentation.ts` | `context`, `repositories`, `lib/feeds` |
| `data/context/` | Logic that several services share and no single repository can hold, such as the session, the channel list and refreshing. Not for the presentation layer | `context`, `repositories`, `lib/feeds` |
| `data/repositories/*.repo.ts` | Reading and writing data, transactions included: database, feeds on the web, sign-in, mail | `repositories`, `lib/db`, `lib/web`, `lib/feeds` |

They build on these parts of `lib/`:

| Folder | Holds | Used by |
| --- | --- | --- |
| `lib/db/` | All SQL, as named operations per table (`db.items.find`), and `schema.sql`. An ORM would replace this folder | repositories |
| `lib/web/` | `fetchUrl` | repositories |
| `lib/feeds/` | Parsing, sanitizing, identifying and formatting, without any I/O | all of `data/` |
| `lib/types.ts` | The types that the presentation layer sees | everyone |

- Services and call sites map one to one: a change to a service affects only the page or action it is named after. `articlePage.service.ts` gathers what the article page needs; there is no general "get feed" service. Small duplications between services are fine.
- Code that several services need goes into a repository if it only reads or writes one kind of data, background work included: `loadIcons` is in `icons.repo.ts`, and two services call it. `data/context/` is only for what combines several repositories, depends on the request (`headers`, `cache`) or prepares data for display. Do not add a file there just because two places call the same function.
- A service returns the least its page needs, ready to render: names with their fallback, formatted dates, sanitized HTML. The types are in `lib/types.ts`. Database rows never reach a page.
- Every service returns `Promise<Result<Data, Errors>>` (`lib/types.ts`): an object with either `data` or `error`. An error is a string such as `"unauthenticated"`, and the return type lists all of them. The page or action decides what each one does: redirect to `/login`, show a message, `notFound()`. Bugs and outages may still throw.
- An action and its service have the same name: `markRead` uses `data/services/actions/markRead.service.ts`.
- Components do not call services. Pages and layouts pass data in as props, as a promise if it should not hold up the page.
- Actions read the form, call their service, then set cookies, revalidate and redirect. Checks are in the service, the words for its errors in the action.
- Repositories take the user's id as an argument. Services get it from `getUserId()` in `data/context/session`.
- `lint/dataLayers.mjs` enforces the folders, file names and imports, the one call site per service, that services return a `Result`, and that SQL stays in `lib/db/`. Type imports are free within `data/` and `lib/`.

## How it works

- **Auth:** `sendOtp` emails a code (at most one a minute per address) and stores the address in the `zenread.otp.email` cookie; `verifyOtp` exchanges the code for a session, creating the user if new. Sessions are rows in Postgres. There is no auth API route: everything on the web goes through Server Actions, which skip better-auth's rate limiter. Every page redirects signed-out users to `/login` itself: layouts do not run again when a link is followed.
- **Data:** `feeds` and `items` are stored once and shared by all users. `channels` is a user's subscription to a feed, unique per user and URL; a trigger sets its `feed_id` and creates the feed. `item_states` holds read and saved times per user; an article is unread without a `read_at`. Plus `otp_cooldown`, `rate_limits` and better-auth's tables.
- **Refreshing:** a loop in the app process looks for due feeds (`next_fetch_at`) every minute and writes `heartbeat`. Feeds are due hourly, failing ones less often (up to a day). `claimFeed` reserves a feed, so several processes can run at once. Pages only read the database. A feed counts as broken (`getChannels`) after three failures in a row and three hours without success.
- **Icons:** `loadIcons` (`data/repositories/icons.repo.ts`) looks for the icon of a feed's website (`feeds.site_url`) once the feed is added, again after 90 days, or after a week if there was none. The refresh loop and `addChannel` call it. Icons are stored in `feeds` and served by `/feed-icon/<channel id>`, so that sites do not see who reads them. They are files from strangers, SVGs included: keep the response headers of that route.
- **Moved feeds:** when permanent redirects have led to the same address for a day without a failure, `moveFeed` follows them. Articles stay only if the address is the same apart from `https` or `www.`. They never go over to any other address, even on the same host, since a feed could plant articles that way; read and saved states do, and `start_channels` then decides about articles the old feed did not have.
- **Read state:** changed only by Server Actions, never while rendering: links are prefetched, and feed images can point at our URLs. `start_channels` (SQL) marks all but the newest 5 articles as read for a new subscription. It runs from a trigger on `channels` and from `storeFeed` (`data/repositories/feeds.repo.ts`), because articles may arrive before or after the subscription; `channels.started` says it is done. With `user_settings.show_counts` off, no unread number may appear anywhere.
- **Undoing "Mark all as read":** `undoMarkAllRead` finds the articles by their `read_at`, so nothing else is stored. Those that already had a row in `item_states` get one microsecond more; the rows of the others are deleted again, because any row keeps an article from being hidden for its age. The browser offers the undo until another list is opened (`lib/markedAll.ts`).
- **Lists:** a `listId` is `all`, `folder-<id>`, the id of a subscription, or `saved`, which has its own query and view (`SavedItemsList`). `IN_LIST` in `lib/db/items.ts` is the one condition that says which articles the other lists have. Lists are sorted by `sort_at`, never by `published_at`, and load 100 articles at a time. The browser keeps what it already shows: `mergeRows` adds each new answer of the server, so articles read under "Unread only" stay until the reader leaves the list.
- **Quiet feeds:** two settings per subscription, both off by default. `channels.in_all` leaves a feed out of All. `hide_after_days` hides unread articles by age: `hidden` in `lib/db/items.ts` is the one condition for this and for muted words. Hidden articles are never deleted or marked read, unread counts leave them out, and every list says how many it hides. A `listId` ending in `-hidden` includes them.
- **Muted words:** `mutes` holds a user's words, for all feeds or one (`channel_id`). `muted_ids` (SQL) finds their articles in the user's feeds through `items.search_vector`, so nothing is stored per article. Use it only through `getMuted` (`data/context/mutes.ts`): it runs once per request and, like the search, through `limiter` (`lib/db/limiter.ts`), so that one account cannot take the database connections of everybody. It returns an error (`MutedError`) when that takes too long; show it instead of a list with the wrong articles. Saved articles are never hidden, and the search still finds muted ones. A word reaches SQL only as text through `phraseto_tsquery`, never as a pattern. In texts over 10,000 bytes the index can lose the positions of words, so phrases are also looked up literally there. `words` (SQL) decides what a word is, for articles and mutes alike: changing it means making both generated columns again.
- **Buttons of the open article:** they are in its row in the list (`EntryActions`). `ArticleBar`, below the article, has them on small screens, where the list is hidden, and whenever no element is marked `data-entry`, because the article is not in the list. A row marked `data-next` is what "Next" opens. Changes go to the list through `report` (`lib/itemChange.ts`), since the server only sends its first page again.
- **Shortcuts:** `Shortcuts.tsx` presses the buttons and links that are on the page, found by id or `data-action`. A new key also goes into `ShortcutKeys.tsx`. They must stay switchable (`user_settings.shortcuts`), since single letters clash with screen readers and voice control.
- **Folders:** one level, one per feed (`channels.folder_id`). Deleting a folder keeps its feeds; an empty folder stays until it is deleted. Feeds are dragged into and out of folders in `SidebarFeeds.tsx`, which shows the move (`lib/moveFeed.ts`) before the server answers. Dragging is an extra: "Move to folder" in the feed's menu must keep doing the same for keyboards and touch.
- **Saved articles:** `item_states.saved_at`. They outlive the subscription and the feed's own list, so single articles are looked up with `ACCESSIBLE` in `lib/db/accessible.ts` (followed or saved), not through `channels`. Clean-up must lock the feed row before it checks for saved articles, because `setSaved` locks it too.
- **Highlights and notes:** `highlights` holds passages (`quote`) and notes on whole articles (empty `quote`). Adding one also saves the article. Rows have their own copy of the title and link and no foreign key on `item_id`, so they outlive the article; never delete them in a clean-up. `position` counts the characters before the quote without whitespace, and `findQuote` (`lib/articleText.ts`) looks for the quote nearest to it; if the article no longer has it, it is listed below. They are drawn with the CSS Custom Highlight API (`::highlight` in `app/globals.css`), so the article's HTML stays as it is. An account can have 2 MB of them (`highlights.repo.ts`). Phone apps do not get them.
- **Selecting text:** a page can neither move nor see the menu a phone shows for selected text. On touch screens `useChosenText` therefore ends the browser's selection and shows the passage with our own handles and pop-over (`TextPopover`). With a mouse the browser's selection stays. Check changes on a real iPhone.
- **Articles:** identified within a feed by its own id, then link, then title and date, plus the text if those are not enough (`itemGuids`). An id that differs only in a trailing `#<number>` is the same article if link and date match (the BBC does this); any other new id is a new article. Articles are updated in place, so `items.id` in URLs is permanent. Articles are deleted 90 days after they left the feed (`left_at`), or earlier if more than 1,000 are stored; the last 100, saved ones and any still in the feed stay. Feeds nobody follows are dropped unless someone saved an article.
- **Search:** at most two run at once and one per user, each for at most 3 seconds (`searchItems` in `data/repositories/search.repo.ts`), so searches cannot hold up other pages. They cover followed feeds and saved articles, also hidden ones. `items.search_vector` is generated from the title and `search_text`, the first 100,000 characters of the article's text, or from the excerpt if that is empty. Set `search_text` to null whenever `content` changes; `indexItems` in the refresh loop fills it in within a minute. Words match from their beginning, without stemming. `words` (SQL) separates what Postgres would index as one word. Queries in scripts without spaces, and names such as C++, use the index only to preselect and are then compared literally.
- **Storage:** `storeFeed` keeps at most 5 MB of articles per feed, not counting saved ones that left it: it deletes the oldest that left the feed, never one that is still listed, since that would come back as unread. If the feed's answer alone is larger, or the database is above `MAX_DATABASE_MB` (`db.storage.isFull`), new articles are left out, `feeds.left_out` says why, and the ETag is dropped so that they get another chance. An account can save 100 MB (`withoutRoom` in `data/repositories/items.repo.ts`), and saved articles are never deleted for space; once everyone who saved an article is over that, updates that make it longer are ignored. Whatever else stores article text must check `db.storage.isFull` and count in `SIZE` (`lib/db/storage.ts`).
- **Limits:** `claim` in `data/repositories/limits.repo.ts` uses up an attempt in the `rate_limits` table; the refresh loop deletes what has expired. Visitors who are not signed in are told apart by the last `X-Forwarded-For` entry (`lib/visitor.ts`). The limit of 200 feeds per account is a trigger on `channels` (SQLSTATE `ZR001`); `isAccountFull` in `lib/db/errors.ts` relies on that code.
- **Phone apps:** `/api/greader` has only the calls that Newsboat and Capy Reader make, which also cover what NetNewsWire needs to read and sync, but not to add, rename or move feeds. It accepts app passwords and never the web session, and an app password opens nothing else. The token an app gets is derived from the password, only its hash is stored, and deleting the row ends both. Apps treat articles missing from the unread ids as read, so the reading list includes feeds outside All; `hidden` (`lib/db/items.ts`) applies as on the web. A feed's id is `channels.id`. Each account gets one request at a time (`inTurn`), and sanitizing (`data/context/reader.ts`) pauses in between, so that apps cannot slow down everyone else. Stars beyond the limit of saved articles (`withoutRoom`) are dropped with an OK, because Capy Reader repeats failed ones forever.
- **Outgoing requests:** `fetchUrl` is the only way to request a URL that a user or feed supplied; never pass one to `fetch`. It connects only to the public address it checked, checks again on every redirect, and limits time (8 s in total), size (10 MB decompressed) and redirects. Ask other people's servers as rarely as the feature allows, and say in the pull request how often that is. `ALLOW_PRIVATE_FEEDS=true` turns the address check off, for test feeds on localhost. Development only.
- **Adding a feed:** `addChannel` accepts a site or feed address, with or without `https://`. A page that advertises one feed subscribes to it. For several it returns them as `feeds`, and the form submits the chosen URL to `addChannel` again.
- **OPML:** the action `importOpml` adds feeds row by row, so a bad entry stops nothing, and the background refresh loads their articles. New feeds go into the outermost folder the file names; feeds the user already has are not moved.
- **Feed HTML:** `Item.summary`, `Item.content` and the `items.content` column are unsafe HTML as the feed sent it. They must pass through `sanitizeArticle` or `htmlToText` before they leave the data layer; `toArticleDetails` in `data/context/articleDetails.ts` does it for articles.
- **Teasers:** feeds do not say whether they send whole articles, so `findTeaser` (`lib/feeds/teaser.ts`) guesses from the text: a "Read more" link or "…" at the end, or under 400 characters. The last could be a short post, so its note under the article only says "may be". Nothing is stored or fetched.
- **Caching:** nothing is cached between requests. Actions that change what pages show call `revalidatePath("/", "layout")` to clear the browser's copy.
- **Visited lists:** the browser keeps every list that was open (`lib/keptLists.ts`, in memory only) and shows it at once on the next visit, from `channel/(list)/loading.tsx`, while the server sends it again. So whatever the reader changes must reach the kept lists too: pass every change of an article to `report` (`lib/itemChange.ts`). Everything else that decides what lists contain, such as settings and muted words, belongs in `listsVersion` (`readerLayout.service.ts`); lists kept under another version, or for another user, are never shown.
- **Database schema:** `lib/db/schema.sql` runs on every server start and is retried until it succeeds, so requests wait while the database is down. Every statement must be safe to re-run (`IF NOT EXISTS`). Changing an existing table needs an `ALTER TABLE ... IF NOT EXISTS` style statement. Upgrading better-auth may require schema changes.
- **Authorization:** there is no Row Level Security. Every service checks who is signed in. Every query on user data must filter by the signed-in user's id; queries on `feeds` and `items` must go through that user's `channels` or `item_states`.

## Conventions

- Modules under test import each other as `./name.ts`, not with the `@/` alias, because Node runs them directly.
- Dark mode follows the OS setting (`prefers-color-scheme`); there is no theme switch. Use the colour tokens in `app/globals.css`, which meet WCAG AA in both themes.
- The app looks like ink on paper: a flat sheet (`sheet-flat` in `app/globals.css`) lies on a desk (`bg-desk`), without gradients or shadows. Only dialogs and menus have a shadow (`sheet`, `shadow-sheet`), since they lie above it. What is read is set in Literata (`font-serif`), controls in Inter. `mark`, ballpoint blue, is only for what is unread, open, saved or switched on, for links and quotes in articles, and for the handles of selected text. `marker`, yellow, is only for highlights.
- Columns and pages that scroll use `ScrollArea` (`components/ui/scroll-area.tsx`), which draws its scrollbar over the content, so keep the last 12px at the edge free of buttons.
- Emails look like the app, but mail programs know neither its CSS nor its fonts. `lib/signInEmail.ts` therefore repeats the colours of `app/globals.css`; change both together. Mails load nothing from the web, and always have a plain text version too.
- Dialogs render into the body (`useBody` in `components/ui/dialog.tsx`), because the feeds are a popover on small screens and hide everything inside them when they close.

## Known problems

Security:

- Sign-up is limited only by `ALLOWED_EMAILS`; without it, it is open.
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
