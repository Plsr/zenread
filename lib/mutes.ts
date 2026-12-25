import { cache } from "react";
import { getUserId } from "./auth";
import { pool } from "./db";
import { limiter } from "./limits";
import { transaction } from "./refresh";

export const MAX_MUTES = 50;
export const MAX_LENGTH = 100;
// Of all words together: long phrases take long to look for.
const MAX_TOTAL = 1_000;

export type Mute = { id: number; word: string; channel_id: number | null };

export const getMutes = cache(async (userId?: string) => {
  const res = await pool.query<Mute>(
    `SELECT id, word, channel_id FROM mutes WHERE user_id = $1
     ORDER BY lower(word), id`,
    [userId ?? (await getUserId())]
  );
  return res.rows;
});

const limited = limiter({
  running: 3,
  wait: 10_000, // someone may open many tabs at once
  busy: "Several of your lists are loading at once. Try again in a moment",
  crowded: "Many people are loading their lists. Try again in a moment",
  slow: "Looking for your muted words took too long. Try again, or remove some of them in your account",
});

// The ids of the articles with a muted word, once per page. Throws a LoadError
// if that takes too long; say so then, rather than show or hide the wrong ones.
// Pages leave out the user; phone apps have no session to take it from.
export const getMuted = cache(async (appUserId?: string) => {
  const userId = appUserId ?? (await getUserId());
  // Without an argument, the page's own call of getMutes is reused.
  const mutes = await (appUserId ? getMutes(appUserId) : getMutes());
  if (!userId || mutes.length === 0) return [];

  const res = await limited(userId, (client) =>
    client.query<{ ids: number[] }>(
      "SELECT coalesce(array_agg(id), '{}') AS ids FROM muted_ids($1) AS id",
      [userId]
    )
  );
  return res.rows[0].ids;
});

// Without a channel, for all feeds. Returns an error message, if any.
export const addMute = async (word: string, channelId: number | null) => {
  const userId = await getUserId();

  return transaction(async (client) => {
    // Locked, so that parallel requests cannot exceed the limit. "No key" lets
    // a feed refresh go on that refers to the user.
    await client.query(`SELECT 1 FROM "user" WHERE id = $1 FOR NO KEY UPDATE`, [userId]);
    const res = await client.query<{ full: boolean; long: boolean; empty: boolean; known: boolean }>(
      `SELECT (SELECT count(*) FROM mutes WHERE user_id = $1) >= $4 AS full,
         (SELECT coalesce(sum(length(word)), 0) FROM mutes WHERE user_id = $1)
           + length($2) > $5 AS long,
         numnode(phraseto_tsquery('simple', words($2))) = 0 AS empty,
         $3::int IS NULL
           OR EXISTS (SELECT 1 FROM channels WHERE id = $3 AND user_id = $1) AS known`,
      [userId, word, channelId, MAX_MUTES, MAX_TOTAL]
    );
    const [{ full, long, empty, known }] = res.rows;
    if (empty) return "Enter a word with letters or digits";
    if (!known) return "You no longer follow this feed";
    if (full) return `You can mute at most ${MAX_MUTES} words. Remove one first`;
    if (long) {
      return `Your muted words can have ${MAX_TOTAL} characters together. Remove one first`;
    }

    await client.query(
      `INSERT INTO mutes (user_id, word, channel_id) VALUES ($1, $2, $3)
       ON CONFLICT DO NOTHING`,
      [userId, word, channelId]
    );
    return "";
  });
};

export const removeMute = async (id: number) => {
  await pool.query("DELETE FROM mutes WHERE id = $1 AND user_id = $2", [
    id,
    await getUserId(),
  ]);
};
