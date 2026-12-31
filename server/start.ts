import "server-only";
import { setTimeout } from "node:timers/promises";
import { applySchema, isDatabaseFull, sql } from "./db";
import { refreshDue, removeUnusedFeeds } from "./feeds";
import { loadIcons } from "./icons";

const tick = async () => {
  try {
    // Tells from outside whether this loop still runs
    await sql`
      INSERT INTO heartbeat DEFAULT VALUES ON CONFLICT (id) DO UPDATE SET beat_at = now()`;
    await removeUnusedFeeds();
    await sql`DELETE FROM rate_limits WHERE resets_at <= now()`;
    if (await isDatabaseFull(sql)) {
      console.error("Database larger than MAX_DATABASE_MB: no new articles are stored");
    }
  } catch (error) {
    console.error("Refresh loop failed", error);
  }
  void refreshDue();
  void loadIcons();
};

// Applies the database schema, then keeps feeds up to date.
export const startServer = async () => {
  // The database may start after the app, and Next.js never calls this again if
  // it throws: retry until it works.
  for (;;) {
    try {
      await applySchema();
      break;
    } catch (error) {
      console.error("Could not apply the database schema, retrying", error);
      await setTimeout(2000);
    }
  }

  setInterval(() => void tick(), 60_000);
  void tick();
};
