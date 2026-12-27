import { setTimeout } from "node:timers/promises";
import type { Db } from ".";
import { isTimeout } from "./errors";

const TIMEOUT = 3_000;

// For queries that can take seconds, since every page needs one of the 10
// database connections: few run at once, one per user, each for 3 seconds at
// most. The others wait, without a connection, for `wait` milliseconds. Returns
// one of the three words instead of a result if that is not enough.
// ponytail: counted per process; use database locks with several app servers.
export const createLimiter =
  (transaction: <T>(run: (tx: Db) => Promise<T>) => Promise<T>) =>
  <const Error extends string>(limits: {
    running: number;
    wait: number;
    busy: Error; // the user's own query is still running
    crowded: Error; // those of others are
    slow: Error;
  }) => {
    const running = new Set<string>();

    return async <T>(
      userId: string,
      run: (tx: Db) => Promise<T>
    ): Promise<T | Error> => {
      const end = Date.now() + limits.wait;
      while (running.has(userId) || running.size >= limits.running) {
        if (Date.now() > end) {
          return running.has(userId) ? limits.busy : limits.crowded;
        }
        await setTimeout(50);
      }
      running.add(userId);
      try {
        return await transaction(async (tx) => {
          await tx.limitTime(TIMEOUT);
          return run(tx);
        });
      } catch (error) {
        if (isTimeout(error)) return limits.slow;
        throw error;
      } finally {
        running.delete(userId);
      }
    };
  };
