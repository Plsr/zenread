# zenread

A small RSS reader built with Next.js and Postgres. Sign in with an emailed code, subscribe to feeds by pasting a site's address, and read them in three columns. Import and export your subscriptions as OPML. Phone apps that support the Google Reader API can sync with it. zenread follows the system's light or dark setting and can be added to a phone's home screen.

## Local development

Needs Node 22+ and Docker with Compose.

```bash
./scripts/dev-setup.sh   # creates .env.local, starts Postgres and Mailpit, installs dependencies
npm run dev              # http://localhost:3000/login
```

Nothing is really emailed in development. [Mailpit](https://mailpit.axllent.org) catches every message; read it at http://localhost:8025, or from a script (this is how an agent signs in):

```bash
curl -s http://localhost:8025/view/latest.txt   # text of the newest message, containing the code
```

Stop the services with `docker compose -f compose.dev.yml down`; add `-v` to also wipe the database. The script also works in cloud sandboxes, where it starts the Docker daemon if needed.

The database schema (`lib/db/schema.sql`) is applied when the app starts.

## Deploying on Coolify

1. Create a PostgreSQL 17 database (`postgres:17-alpine`) on the same server and destination the app will use, with `zenread` as user and database name. Start it, and set up scheduled backups for it.
2. Create a resource from this repository and pick the **Docker Compose** build pack, with Compose location `/docker-compose.yml`.
3. Set the domain of the `app` service.
4. Set the four variables Coolify cannot generate:
   - `DATABASE_URL`, the database's internal **Postgres URL**
   - `SMTP_URL`, e.g. `smtps://user:password@smtp.example.com:465` (URL-encode special characters)
   - `EMAIL_FROM`, e.g. `zenread <login@example.com>`
   - `ALLOWED_EMAILS`, the addresses that may sign in, comma-separated

   Optional: `OPERATOR_NAME` and `CONTACT_EMAIL`, shown on the public pages.
5. Deploy. Coolify generates the auth secret and public URL.

The app reaches the database over Coolify's `coolify` Docker network, so the database needs no public port. If your destination uses another network, change the name in `docker-compose.yml`.

### Deploying automatically

Every pull request and every push to `main` runs `.github/workflows/ci.yml`: lint, types, tests, and a start of the production stack. When a push to `main` passes, the workflow asks Coolify to deploy. To connect it:

1. In Coolify, open the application's **Advanced > Deployment** settings and set **Auto deploy** to manual deployments only. Otherwise Coolify deploys every push without waiting for the checks.
2. On a self-hosted Coolify, enable **API access** under **Settings > Advanced**. GitHub's runners must be able to reach it.
3. Under **Keys & Tokens > API Tokens**, create a token with only the **Deploy** permission. Deployments fail once it expires.
4. In the GitHub repository, under **Settings > Secrets and variables > Actions**, add `COOLIFY_TOKEN` (the token) and `COOLIFY_WEBHOOK` (the **Deploy webhook URL** from the application's **Webhooks** page).

Until both secrets exist, the deploy job only prints a warning. A green deploy job means Coolify queued the deployment; whether it succeeded is shown in Coolify.

### Who can sign in

Only the addresses in `ALLOWED_EMAILS` can sign in. Feeds are only loaded from public internet addresses, so feeds on your own network do not work.

### Limits

- Per account: 200 feeds, 60 new feeds an hour, 10 imports a day and 100 MB of saved articles.
- Per feed: 5 MB of articles, without saved ones that left the feed, and 5 MB of extracted articles.
- Per visitor: 10 sign-in codes a day, 20 code attempts an hour and 20 failed sign-ins of phone apps an hour. Visitors are told apart by the last `X-Forwarded-For` entry, which Coolify's proxy sets. Behind a CDN they all share one limit.
- Above 5 GB of database, no new articles are stored, for anyone, until it is smaller. Reading still works, and the log says why. Set `MAX_DATABASE_MB` to at most a third of the free disk: backups and cleaning up need space too.

Deleting articles makes room for new ones but does not make the database smaller. `vacuum full items;` does. It blocks the site for minutes and needs free space for a copy of the table.

### Opening sign-up to everyone

Do these on the live server first, then remove the `ALLOWED_EMAILS` line from `docker-compose.yml`:

1. **Contact and privacy.** Set `OPERATOR_NAME` and `CONTACT_EMAIL`. Read `/privacy` and correct it for your hosting, email provider, logs and backups.
2. **Firewall.** Apply [docs/firewall.md](docs/firewall.md) and run its checks.
3. **Visitor addresses.** Sign-in limits use the last `X-Forwarded-For` entry, which Coolify's proxy sets. Request a code from your phone's mobile network, then run `select key from rate_limits` on the database: it must show the phone's public address (for IPv6, its first half). If a CDN sits in front, it shows the CDN's address instead, and all visitors behind it share one limit.
4. **Backups.** Schedule database backups in Coolify and store them off the server. Then restore one into an empty database, never the live one, and compare a few counts:

   ```bash
   docker exec <db container> createdb -U zenread restore_test
   docker exec -i <db container> pg_restore -U zenread -d restore_test --no-owner < <backup file>
   docker exec <db container> psql -U zenread -d restore_test -c 'select count(*) from "user"' -c 'select count(*) from channels'
   docker exec <db container> dropdb -U zenread restore_test
   ```

   For a plain SQL backup, use `psql -U zenread -d restore_test` instead of `pg_restore`.
5. **Alert.** Point an uptime monitor outside the server at `https://<your domain>/health`. It answers 503 if the database is down or too large (next step), or feeds have not been refreshed for 5 minutes, otherwise 200. Stop the database briefly to see the alert arrive. Use `/health` only for this monitor, never as the container's health check: with a full database it answers 503 although reading still works.
6. **Disk space.** Set `MAX_DATABASE_MB`, see [Limits](#limits). Above it, `/health` answers 503.

   A few hostile accounts together can reach this limit: each can store about 2 GB in feeds and 100 MB in saved articles. Then no one gets new articles until you act, so do set up the alert. Either raise the limit, or find the accounts that use the most, on the database:

   ```sql
   with readers as (
     select items.id, user_id from items join channels using (feed_id)
     union select item_id, user_id from item_states where saved_at is not null
   ), shares as (
     select *, count(*) over (partition by id) as sharing from readers
   )
   select email, count(distinct feed_id) as feeds,
     pg_size_pretty(sum(octet_length(concat(content, full_html)) / sharing)) as stored,
     (array_agg(distinct url))[1:3] as examples
   from shares join items using (id) join feeds on feeds.id = feed_id
     join "user" on "user".id = user_id
   group by email order by sum(octet_length(concat(content, full_html)) / sharing) desc nulls last limit 20;
   ```

   Articles that several people follow or saved are divided between them. If an account is hostile, delete it. Two minutes later its articles are gone too, and you can shrink the table. That blocks the site for minutes and needs free space for a copy of the table:

   ```sql
   delete from "user" where email = '<address>';
   vacuum full items; -- two minutes later
   ```
7. **Email allowance.** At most 100 codes a day go to addresses without an account, and 20 to each account. Set `SIGN_UP_CODES_PER_DAY` to match your email plan; 0 stops new sign-ups, and anything but a whole number counts as 100.

Known limit: zenread does not limit page requests. An account with 200 large feeds that sends 40 at a time can slow down lists for everyone to a few seconds. If that happens, limit requests per visitor in the reverse proxy.

## Moving channels from Supabase

Sign in to the new instance once with the same email address. Then run this in the Supabase SQL editor:

```sql
select format(
  'insert into channels (url, name, user_id, created_at) select %L, %L, id, %L from "user" where email = %L on conflict do nothing;',
  c.url, c.name, c.created_at, lower(u.email))
from channels c
join auth.users u on u.id::text = c.user_id::text;
```

Run the resulting statements on the new database: in Coolify, open the database's terminal and start `psql -U zenread zenread`. Channels of users who have not signed in yet are skipped. Their articles appear within a minute or two.

See [AGENTS.md](AGENTS.md) for architecture, commands and known problems.
