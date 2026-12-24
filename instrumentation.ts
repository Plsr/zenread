export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { readFile } = await import("node:fs/promises");
    const { join } = await import("node:path");
    const { pool } = await import("./lib/db");

    // Idempotent, so it runs on every server start. It can fail when Postgres
    // is still starting, or in a deadlock with requests to the old server. Next
    // would stay up without a schema and answer every request with an error.
    const schema = await readFile(join(process.cwd(), "db/schema.sql"), "utf8");
    for (let attempt = 1; ; attempt++) {
      try {
        await pool.query(schema);
        break;
      } catch (error) {
        console.error(`Database setup failed (attempt ${attempt} of 5)`, error);
        if (attempt === 5) process.exit(1);
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    }

    const { startRefreshLoop } = await import("./lib/refresh");
    startRefreshLoop();
  }
}
