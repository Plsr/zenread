export const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

// Milliseconds until a failing feed is tried again: 1, 2, 4 ... 24 hours.
export const retryDelay = (errorCount: number, retryAfter?: string) => {
  const seconds = Number(retryAfter);
  const asked = isNaN(seconds) ? Date.parse(retryAfter!) - Date.now() : seconds * 1000;
  return Math.min(Math.max(HOUR * 2 ** (errorCount - 1), asked || 0), DAY);
};

// Up to 10% more, so feeds added together do not stay in step.
export const jitter = (ms: number) => ms * (1 + Math.random() * 0.1);
