import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { appPasswords } from "./appPasswords";
import { channels } from "./channels";
import { type Executor, pool } from "./client";
import { feeds } from "./feeds";
import { folders } from "./folders";
import { heartbeat } from "./heartbeat";
import { highlights } from "./highlights";
import { items } from "./items";
import { itemStates } from "./itemStates";
import { createLimiter } from "./limiter";
import { mutes } from "./mutes";
import { otpCooldown } from "./otpCooldown";
import { rateLimits } from "./rateLimits";
import { search } from "./search";
import { storage } from "./storage";
import { users } from "./users";
import { userSettings } from "./userSettings";

// The only way to the database, and the only folder with SQL. Repositories see
// tables with named operations, so an ORM can replace what is behind them.
const createDb = (sql: Executor) => ({
  appPasswords: appPasswords(sql),
  channels: channels(sql),
  feeds: feeds(sql),
  folders: folders(sql),
  heartbeat: heartbeat(sql),
  highlights: highlights(sql),
  items: items(sql),
  itemStates: itemStates(sql),
  mutes: mutes(sql),
  otpCooldown: otpCooldown(sql),
  rateLimits: rateLimits(sql),
  search: search(sql),
  storage: storage(sql),
  users: users(sql),
  userSettings: userSettings(sql),

  // For the rest of the transaction. isTimeout recognizes the error.
  limitTime: async (milliseconds: number) => {
    await sql.query("SELECT set_config('statement_timeout', $1, true)", [
      String(milliseconds),
    ]);
  },
});

export { isAccountFull, isDuplicate, isInvalidData } from "./errors";
export type { ClaimedFeed, ClaimedIcon } from "./feeds";
export type { Stream } from "./items";

export type Db = ReturnType<typeof createDb>;

export const db = createDb(pool);

// better-auth has its own database adapter and runs its own queries.
export const authDatabase = pool;

// Lock order: channels, then feeds, then items.
export const transaction = async <T>(run: (tx: Db) => Promise<T>) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await run(createDb(client));
    await client.query("COMMIT");
    client.release();
    return result;
  } catch (error) {
    // Closes the connection, which also rolls back.
    client.release(true);
    throw error;
  }
};

export const limiter = createLimiter(transaction);

export const applySchema = async () => {
  await pool.query(await readFile(join(process.cwd(), "lib/db/schema.sql"), "utf8"));
};
