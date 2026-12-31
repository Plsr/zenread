// For background work: one run at a time, since it also finds what is added
// meanwhile. Never throws, because the next run tries again.
export const oneAtATime = (name: string, run: () => Promise<unknown>) => {
  let running = false;
  return async () => {
    if (running) return;
    running = true;
    try {
      await run();
    } catch (error) {
      console.error(`${name} failed`, error);
    } finally {
      running = false;
    }
  };
};
