import { isDatabaseFull, pool } from "@/lib/db";

// Returns what is wrong, if anything.
const check = async () => {
  // Written every minute by the refresh loop.
  const res = await pool.query(
    "SELECT 1 FROM heartbeat WHERE beat_at > now() - interval '5 minutes'"
  );
  if (!res.rowCount) return "feeds are no longer refreshed";
  if (await isDatabaseFull()) return "database larger than MAX_DATABASE_MB";
};

// For an uptime monitor. Public, so it says nothing about the cause.
export const GET = async () => {
  try {
    const problem = await Promise.race([
      check(),
      // A database that hangs gives no error.
      new Promise<never>((_, reject) =>
        setTimeout(reject, 5000, new Error("No answer from the database"))
      ),
    ]);
    if (!problem) return new Response("ok");
    console.error("Health check failed:", problem);
  } catch (error) {
    console.error("Health check failed", error);
  }
  return new Response("unavailable", { status: 503 });
};
