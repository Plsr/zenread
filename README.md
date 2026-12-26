# zenread

A small RSS reader built with Next.js and Postgres. Sign in with an emailed code, subscribe to feeds, and read them in three columns. It follows the system's light or dark setting and can be added to a phone's home screen.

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
4. Deploy. Coolify generates the database password, auth secret and public URL. The database lives in the `db-data` volume; set up backups for it.

Only the addresses in `ALLOWED_EMAILS` can sign in. If you remove that limit, anyone who can reach the site and receive email can sign up and make the server load feeds. Feeds are only loaded from public internet addresses, so feeds on your own network do not work.

### Pull request previews

Coolify can deploy each pull request to its own URL, with its own empty database, and remove it when the pull request is closed. This repository is public and a preview runs the pull request's code on the server, so only branches pushed to this repository may deploy, never forks.

1. Update Coolify to v4.5.0 or newer. Older versions decide partly by the author's GitHub association, and v4.1.1 and older let some outside contributors deploy from forks.
2. Under **Sources**, the GitHub App needs **Pull requests: Read and write** and the **Pull request** event. An application without a GitHub App needs a webhook for pull request events instead (**Webhooks** in Coolify), and gets no comments on pull requests.
3. Add a wildcard DNS record that points to the server, e.g. `*.preview.example.com`.
4. In the application, open **Preview Deployments**:
   - Turn on **Enable preview deployments**.
   - Keep **PR deployment access** on **Repository members only**. Never choose **Public (fork PRs allowed)**.
   - Set the URL template, e.g. `{{pr_id}}.preview.example.com`.
5. Under **Environment Variables**, check that the preview group has `SMTP_URL`, `EMAIL_FROM` and `ALLOWED_EMAILS`. Do not add `DATABASE_URL`.
6. Under **Persistent Storage**, keep **Add suffix for PR deployments** on for `db-data`. Without it, previews use the production database volume.

Everyone with write access to the repository can deploy, including bots that push branches. **Load Pull Requests** in Coolify also lists forks; deploying one from there runs its code on the server.

## Moving channels from Supabase

Sign in to the new instance once with the same email address. Then run this in the Supabase SQL editor:

```sql
select format(
  'insert into channels (url, name, user_id, created_at) select %L, %L, id, %L from "user" where email = %L;',
  c.url, c.name, c.created_at, lower(u.email))
from channels c
join auth.users u on u.id::text = c.user_id::text;
```

Run the resulting statements on the new database: in Coolify, open a terminal on the `db` container and start `psql -U zenread zenread`. Channels of users who have not signed in yet are skipped. Redeploy the app afterwards: the channel list is cached, and direct database inserts do not show until the cache is gone.

See [AGENTS.md](AGENTS.md) for architecture, commands and known problems.
