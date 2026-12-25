# zenread

A small RSS reader built with Next.js and Postgres. Sign in with an emailed code, subscribe to feeds by pasting a site's address, and read them in three columns. Import and export your subscriptions as OPML. Phone apps that support the Google Reader API can sync with it.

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

The database schema (`db/schema.sql`) is applied when the app starts.

## Deploying on Coolify

1. Create a resource from this repository and pick the **Docker Compose** build pack, with Compose location `/docker-compose.yml`.
2. Set the domain of the `app` service.
3. Set the three variables Coolify cannot generate:
   - `SMTP_URL`, e.g. `smtps://user:password@smtp.example.com:465` (URL-encode special characters)
   - `EMAIL_FROM`, e.g. `zenread <login@example.com>`
   - `ALLOWED_EMAILS`, the addresses that may sign in, comma-separated

   Optional: `OPERATOR_NAME` and `CONTACT_EMAIL`, shown on the public pages.
4. Deploy. Coolify generates the database password, auth secret and public URL. The database lives in the `db-data` volume; set up backups for it.

Only the addresses in `ALLOWED_EMAILS` can sign in. Feeds are only loaded from public internet addresses, so feeds on your own network do not work.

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
5. **Alert.** Point an uptime monitor outside the server at `https://<your domain>/health`. It answers 503 if the database is down or too large (next step), or feeds have not been refreshed for 5 minutes, otherwise 200. Stop the `db` service briefly to see the alert arrive.
6. **Disk space.** Above 5 GB of database, no new articles are stored, for anyone, until it is smaller. Reading still works, `/health` answers 503 and the log says why. Set `MAX_DATABASE_MB` to at most a third of the free disk: backups and cleaning up need space too.

   To recover, raise the limit, or find the largest feeds, remove them, and shrink the table. Shrinking blocks the site for minutes and needs free space for a copy of the table:

   ```sql
   select feed_id, url, count(*), pg_size_pretty(sum(octet_length(concat(content, full_html)))) from items join feeds on feeds.id = feed_id group by 1, 2 order by sum(octet_length(concat(content, full_html))) desc nulls last limit 20;
   vacuum full items;
   ```
7. **Email allowance.** At most 100 codes a day go to addresses without an account, and 20 to each account. Set `SIGN_UP_CODES_PER_DAY` to match your email plan; 0 stops new sign-ups, and anything but a whole number counts as 100.

Limits: 10 sign-in codes a day, 20 code attempts an hour and 20 failed app sign-ins an hour per visitor, 200 feeds, 60 new feeds an hour and 10 imports a day per account, 10 MB of articles per feed (saved ones do not count) and 5 MB of extracted articles per feed.

## Moving channels from Supabase

Sign in to the new instance once with the same email address. Then run this in the Supabase SQL editor:

```sql
select format(
  'insert into channels (url, name, user_id, created_at) select %L, %L, id, %L from "user" where email = %L on conflict do nothing;',
  c.url, c.name, c.created_at, lower(u.email))
from channels c
join auth.users u on u.id::text = c.user_id::text;
```

Run the resulting statements on the new database: in Coolify, open a terminal on the `db` container and start `psql -U zenread zenread`. Channels of users who have not signed in yet are skipped. Their articles appear within a minute or two.

See [AGENTS.md](AGENTS.md) for architecture, commands and known problems.
