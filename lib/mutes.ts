import { getUserId } from "./auth";
import { pool } from "./db";
import { transaction } from "./refresh";

export const MAX_MUTES = 50;
export const MAX_LENGTH = 100;

export type Mute = { id: number; word: string; channel_id: number | null };

export const getMutes = async () => {
  const res = await pool.query<Mute>(
    `SELECT id, word, channel_id FROM mutes WHERE user_id = $1
     ORDER BY lower(word), id`,
    [await getUserId()]
  );
  return res.rows;
};

// Without a channel, for all feeds. Returns an error message, if any.
export const addMute = async (word: string, channelId: number | null) => {
  const userId = await getUserId();

  return transaction(async (client) => {
    // Locked, so that parallel requests cannot exceed the limit. "No key" lets
    // a feed refresh go on that refers to the user.
    await client.query(`SELECT 1 FROM "user" WHERE id = $1 FOR NO KEY UPDATE`, [userId]);
    const res = await client.query<{ full: boolean; empty: boolean; known: boolean }>(
      `SELECT (SELECT count(*) FROM mutes WHERE user_id = $1) >= $4 AS full,
         numnode(phraseto_tsquery('simple', words($2))) = 0 AS empty,
         $3::int IS NULL
           OR EXISTS (SELECT 1 FROM channels WHERE id = $3 AND user_id = $1) AS known`,
      [userId, word, channelId, MAX_MUTES]
    );
    const [{ full, empty, known }] = res.rows;
    if (empty) return "Enter a word with letters or digits";
    if (!known) return "You no longer follow this feed";
    if (full) return `You can mute at most ${MAX_MUTES} words. Remove one first`;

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
