export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { readFile } = await import("node:fs/promises");
    const { join } = await import("node:path");
    const { pool } = await import("./lib/db");

    // Idempotent, so it runs on every server start.
    await pool.query(
      await readFile(join(process.cwd(), "db/schema.sql"), "utf8")
    );

    const { startRefreshLoop } = await import("./lib/refresh");
    startRefreshLoop();
  }
}
