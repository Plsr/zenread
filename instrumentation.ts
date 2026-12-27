export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startServer } = await import("./data/services/instrumentation.service");
    await startServer();
  }
}
