import { refreshDue } from "@/data/context/refresh";
import { removeUnusedFeeds } from "@/data/repositories/feeds.repo";
import { beat } from "@/data/repositories/heartbeat.repo";
import { removeExpiredLimits } from "@/data/repositories/limits.repo";
import { applySchema } from "@/data/repositories/schema.repo";
import { isDatabaseFull } from "@/data/repositories/storage.repo";
import { purgeExpired } from "@/data/repositories/users.repo";
import type { Result } from "@/lib/types";

const tick = async () => {
  try {
    await beat();
    await removeUnusedFeeds();
    await removeExpiredLimits();
    await purgeExpired();
    if (await isDatabaseFull()) {
      console.error("Database larger than MAX_DATABASE_MB: no new articles are stored");
    }
  } catch (error) {
    console.error("Refresh loop failed", error);
  }
  void refreshDue();
};

// Applies the database schema, then keeps feeds up to date.
export const startServer = async (): Promise<Result<null>> => {
  // Idempotent, so it runs on every server start. The database may start after
  // the app, and Next.js never calls this again if it throws: retry until it works.
  for (;;) {
    try {
      await applySchema();
      break;
    } catch (error) {
      console.error("Could not apply the database schema, retrying", error);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }

  setInterval(tick, 60_000);
  void tick();
  return { data: null };
};
