export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { readFile } = await import("node:fs/promises");
    const { join } = await import("node:path");
    const { pool } = await import("./lib/db");

    const schema = await readFile(join(process.cwd(), "db/schema.sql"), "utf8");

    // Idempotent, so it runs on every server start. The database may start after
    // the app, and Next.js never calls this again if it throws: retry until it works.
    for (;;) {
      try {
        await pool.query(schema);
        break;
      } catch (error) {
        console.error("Could not apply the database schema, retrying", error);
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    }

    const { startRefreshLoop } = await import("./lib/refresh");
    startRefreshLoop();
  }
}
