import type { Executor } from "./client";

// Of all articles a user saved, which no clean-up may delete.
const MAX_SAVED_BYTES = 100 * 1024 * 1024;

// The columns of items that hold text from feeds
export const SIZE = `(octet_length(guid) + octet_length(title) + octet_length(link)
  + octet_length(excerpt) + coalesce(octet_length(content), 0))`;

// Extracted texts have their own limit per feed, but count as saved.
export const SAVED_SIZE = `(${SIZE} + coalesce(octet_length(full_html), 0))`;

// SQL: how much the saved articles of a user take up
const savedBytes = (user: string) => `(
  SELECT coalesce(sum(${SAVED_SIZE}), 0) FROM item_states JOIN items ON items.id = item_id
  WHERE user_id = ${user} AND saved_at IS NOT NULL)`;

// SQL: how many bytes the user can still save, negative if over the limit
export const savingRoom = (user: string) => `(${MAX_SAVED_BYTES} - ${savedBytes(user)})`;

// SQL: whether the saved articles of a user, plus some bytes, are within the limit
export const roomToSave = (user: string, extra: string) =>
  `(${savedBytes(user)} + ${extra} <= ${MAX_SAVED_BYTES})`;

export const storage = (sql: Executor) => ({
  // Above this size no new articles are stored, so that feeds cannot fill the
  // disk: a full one stops Postgres for everyone. Deleting articles frees space
  // for new ones, but rarely makes the files smaller; see the README.
  isFull: async () => {
    const setting = process.env.MAX_DATABASE_MB ?? "";
    const max = (/^\d{1,9}$/.test(setting) ? Number(setting) : 5000) * 1_000_000;
    const res = await sql.query<{ full: boolean }>(
      "SELECT pg_database_size(current_database()) > $1::bigint AS full",
      [max]
    );
    return res.rows[0].full;
  },
});
