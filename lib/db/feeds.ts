import type { Executor } from "./client";

export type ClaimedFeed = {
  id: number;
  url: string;
  etag: string | null;
  last_modified: string | null;
  error_count: number;
  moved_to: string | null;
  move_due: boolean;
};

export type ClaimedIcon = { id: number; site_url: string };

// Nobody follows it and nobody saved one of its articles.
const UNUSED = `NOT EXISTS (SELECT 1 FROM channels WHERE feed_id = feeds.id)
       AND NOT EXISTS (
         SELECT 1 FROM items JOIN item_states ON item_id = items.id
         WHERE items.feed_id = feeds.id AND saved_at IS NOT NULL
       )`;

export const feeds = (sql: Executor) => ({
  exists: async (url: string) => {
    const existing = await sql.query(
      "SELECT 1 FROM feeds WHERE md5(url) = md5($1)",
      [url]
    );
    return Boolean(existing.rowCount);
  },

  // The title of a feed that someone already follows, if it loads fine.
  findTitle: async (url: string) => {
    const res = await sql.query<{ title: string }>(
      `SELECT title FROM feeds
       WHERE md5(url) = md5($1) AND succeeded_at IS NOT NULL AND error IS NULL`,
      [url]
    );
    return res.rows[0]?.title as string | undefined;
  },

  findOrCreate: async (url: string) => {
    const res = await sql.query<{ id: number }>(
      `INSERT INTO feeds (url) VALUES ($1)
       ON CONFLICT (md5(url)) DO UPDATE SET url = excluded.url RETURNING id`,
      [url]
    );
    return res.rows[0].id;
  },

  // Makes all feeds of the user due, except those tried in the last 5 minutes.
  markDueForUser: async (userId: string) => {
    await sql.query(
      `UPDATE feeds SET next_fetch_at = now()
       WHERE id IN (SELECT feed_id FROM channels WHERE user_id = $1)
         AND next_fetch_at > now()
         AND (fetched_at IS NULL OR fetched_at < now() - interval '5 minutes')`,
      [userId]
    );
  },

  // Makes one feed due. Returns false if it was tried within the last minute.
  markDueForChannel: async (userId: string, channelId: number) => {
    const res = await sql.query(
      `UPDATE feeds SET next_fetch_at = now() FROM channels
       WHERE feeds.id = feed_id AND channels.id = $1 AND user_id = $2
         AND (fetched_at IS NULL OR fetched_at < now() - interval '1 minute')`,
      [channelId, userId]
    );
    return res.rowCount === 1;
  },

  // Takes the next due feed. Moving next_fetch_at reserves it: no other process
  // gets it, and if this one dies the feed is due again ten minutes later.
  claimDue: async () => {
    const res = await sql.query<ClaimedFeed>(
      `UPDATE feeds SET fetched_at = now(), next_fetch_at = now() + interval '10 minutes'
       WHERE id = (
         SELECT id FROM feeds WHERE next_fetch_at <= now()
           AND EXISTS (SELECT 1 FROM channels WHERE feed_id = feeds.id)
         ORDER BY next_fetch_at LIMIT 1 FOR UPDATE SKIP LOCKED
       )
       -- Without the site's address the whole feed is needed, not a 304.
       RETURNING id, url, CASE WHEN site_url IS NOT NULL THEN etag END AS etag,
         CASE WHEN site_url IS NOT NULL THEN last_modified END AS last_modified, error_count, moved_to,
         coalesce(moved_since < now() - interval '24 hours', false) AS move_due`
    );
    return res.rows[0] as ClaimedFeed | undefined;
  },

  // Marks the feed as loaded just now. Also locks it against a parallel store.
  setLoaded: async (
    id: number,
    feed: {
      title: string;
      etag: string | null;
      lastModified: string | null;
      nextFetchIn: number; // milliseconds
      baseUrl: string;
      siteUrl: string;
    }
  ) => {
    await sql.query(
      `UPDATE feeds SET title = $2, etag = $3, last_modified = $4,
         fetched_at = now(), succeeded_at = now(), error = NULL, error_count = 0,
         next_fetch_at = now() + $5 * interval '1 ms', base_url = $6,
         -- Another site has another icon.
         icon_fetch_at = CASE WHEN site_url IS DISTINCT FROM $7 THEN now() ELSE icon_fetch_at END,
         icon = CASE WHEN site_url = $7 THEN icon END,
         icon_type = CASE WHEN site_url = $7 THEN icon_type END,
         icon_version = CASE WHEN site_url = $7 THEN icon_version END,
         site_url = $7
       WHERE id = $1`,
      [
        id,
        feed.title,
        feed.etag,
        feed.lastModified,
        feed.nextFetchIn,
        feed.baseUrl,
        feed.siteUrl,
      ]
    );
  },

  // Why new articles are missing, null if none are. Unless complete, forgets the
  // ETag: then the feed sends everything again, and what was left out gets
  // another chance.
  setLeftOut: async (id: number, reason: string | null, complete: boolean) => {
    await sql.query(
      `UPDATE feeds SET left_out = $2::text,
         etag = CASE WHEN $3 THEN etag END,
         last_modified = CASE WHEN $3 THEN last_modified END
       WHERE id = $1`,
      [id, reason, complete]
    );
  },

  setUnchanged: async (id: number, nextFetchIn: number) => {
    await sql.query(
      `UPDATE feeds SET succeeded_at = now(), error = NULL, error_count = 0,
         next_fetch_at = now() + $2 * interval '1 ms' WHERE id = $1`,
      [id, nextFetchIn]
    );
  },

  setFailed: async (
    id: number,
    failure: { error: string; errorCount: number; nextFetchIn: number }
  ) => {
    // Unless someone added the feed in the meantime, which loaded it.
    await sql.query(
      `UPDATE feeds SET error = $2, error_count = $3, moved_to = NULL, moved_since = NULL,
         next_fetch_at = now() + $4 * interval '1 ms'
       WHERE id = $1 AND (succeeded_at IS NULL OR succeeded_at < fetched_at)`,
      [id, failure.error, failure.errorCount, failure.nextFetchIn]
    );
  },

  // Where permanent redirects lead. Keeps the time if that did not change.
  setMovedTo: async (id: number, movedTo: string | null) => {
    await sql.query(
      `UPDATE feeds SET moved_to = $2::text, moved_since = CASE
         WHEN $2::text IS NULL THEN NULL
         WHEN moved_to = $2::text THEN moved_since
         ELSE now() END
       WHERE id = $1`,
      [id, movedTo]
    );
  },

  setUrl: async (id: number, url: string) => {
    await sql.query(
      "UPDATE feeds SET url = $2, moved_to = NULL, moved_since = NULL WHERE id = $1",
      [id, url]
    );
  },

  // Takes the next feed whose icon is due. Without an icon, it is due again
  // a week later.
  claimIconDue: async () => {
    const res = await sql.query<ClaimedIcon>(
      `UPDATE feeds SET icon_fetch_at = now() + interval '7 days'
       WHERE id = (
         SELECT id FROM feeds WHERE icon_fetch_at <= now() AND site_url IS NOT NULL
           AND EXISTS (SELECT 1 FROM channels WHERE feed_id = feeds.id)
         ORDER BY icon_fetch_at LIMIT 1 FOR UPDATE SKIP LOCKED
       )
       RETURNING id, site_url`
    );
    return res.rows[0] as ClaimedIcon | undefined;
  },

  // Unless the feed has another site by now. Sites rarely change their icon.
  setIcon: async (
    { id, site_url }: ClaimedIcon,
    { body, type }: { body: Buffer; type: string }
  ) => {
    await sql.query(
      `UPDATE feeds SET icon = $3::bytea, icon_type = $4, icon_version = md5($3::bytea),
         icon_fetch_at = now() + interval '90 days'
       WHERE id = $1 AND site_url = $2`,
      [id, site_url, body, type]
    );
  },

  findIcon: async (userId: string, channelId: number) => {
    const res = await sql.query<{ body: Buffer; type: string }>(
      `SELECT icon AS body, icon_type AS type FROM feeds JOIN channels ON feed_id = feeds.id
       WHERE channels.id = $1 AND user_id = $2 AND icon IS NOT NULL`,
      [channelId, userId]
    );
    return res.rows[0] as { body: Buffer; type: string } | undefined;
  },

  // Makes a clean-up of the articles' feeds wait, or waits for one.
  lockForItems: async (itemIds: number[]) => {
    await sql.query(
      `SELECT 1 FROM feeds WHERE id IN (SELECT feed_id FROM items WHERE id = ANY ($1::int[]))
       ORDER BY id FOR SHARE`,
      [itemIds]
    );
  },

  lockUnused: async () => {
    const res = await sql.query<{ id: number }>(
      `SELECT id FROM feeds WHERE ${UNUSED} FOR UPDATE SKIP LOCKED`
    );
    return res.rows.map((feed) => feed.id);
  },

  // Checks again whether they are unused.
  removeUnused: async (ids: number[]) => {
    await sql.query(`DELETE FROM feeds WHERE id = ANY ($1) AND ${UNUSED}`, [ids]);
  },
});
