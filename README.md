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

The database schema (`server/schema.sql`) is applied when the app starts.

## Deploying on Coolify

1. Create a PostgreSQL 17 database (`postgres:17-alpine`) on the same server and destination the app will use, with `zenread` as user and database name. Start it, and set up scheduled backups for it.
2. Create a resource from this repository and pick the **Docker Compose** build pack, with Compose location `/docker-compose.yml`.
3. Set the domain of the `app` service.
4. Set the four variables Coolify cannot generate:
   - `DATABASE_URL`, the database's internal **Postgres URL**
   - `SMTP_URL`, e.g. `smtps://user:password@smtp.example.com:465` (URL-encode special characters)
   - `EMAIL_FROM`, e.g. `zenread <login@example.com>`
   - `ALLOWED_EMAILS`, the addresses that may sign in, comma-separated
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

The addresses in `ALLOWED_EMAILS` can sign in, and everyone an admin let in. If you remove `ALLOWED_EMAILS`, anyone who can reach the site and receive email can sign up and make the server load feeds. Feeds are only loaded from public internet addresses, so feeds on your own network do not work.

Everyone else can leave their address at `/waitlist`. Admins see who did in the back office at `/admin`, which their account settings link to. **Let in** gives the address access and sends it an email; **Remove** only takes it off the list.

To make yourself an admin, sign in once. Then open the database's terminal in Coolify, start `psql -U zenread zenread` and run this with your own address:

```sql
update "user" set role = 'admin' where email = 'you@example.com';
```

It must answer `UPDATE 1`. Setting the role back to `user` takes effect at once.

To take back access, find the id of the person with `select id, email from "user";` and run the following with it. It leaves their data. If the address is also in `ALLOWED_EMAILS`, remove it there and redeploy.

```sql
delete from allowed_emails where email = (select email from "user" where id = '…');
delete from session where "userId" = '…';
delete from app_passwords where user_id = '…';
```

### Limits

- Per account: 200 feeds, 60 new feeds an hour, 10 imports a day, 100 MB of saved articles, and 2 MB of highlights and notes.
- Per feed: 5 MB of articles, without saved ones that left the feed.
- Per visitor: 20 failed sign-ins of phone apps and 10 requests to join the waitlist an hour. Visitors are told apart by the last `X-Forwarded-For` entry, which Coolify's proxy sets. Behind a CDN they all share one limit.
- Above 5 GB of database, no new articles are stored, for anyone, until it is smaller. Reading still works, and the log says why. Set `MAX_DATABASE_MB` to at most a third of the free disk: backups and cleaning up need space too.

Deleting articles makes room for new ones but does not make the database smaller. `vacuum full items;` does. It blocks the site for minutes and needs free space for a copy of the table.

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
