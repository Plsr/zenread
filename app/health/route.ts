import { pool } from "@/lib/db";

// For an uptime monitor. Public, so it says nothing about the cause.
export const GET = async () => {
  try {
    // Written every minute by the refresh loop.
    const res = await Promise.race([
      pool.query(
        "SELECT 1 FROM heartbeat WHERE beat_at > now() - interval '5 minutes'"
      ),
      // A database that hangs gives no error.
      new Promise<never>((_, reject) =>
        setTimeout(reject, 5000, new Error("No answer from the database"))
      ),
    ]);
    if (res.rowCount) return new Response("ok");
    console.error("Health check failed: feeds are no longer refreshed");
  } catch (error) {
    console.error("Health check failed", error);
  }
  return new Response("unavailable", { status: 503 });
};
