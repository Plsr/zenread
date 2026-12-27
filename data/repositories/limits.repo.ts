import { db } from "@/lib/db";

// Uses up one of max attempts per window, false if none is left.
export const claim = async (key: string, max: number, seconds: number) =>
  max >= 1 && db.rateLimits.claim(key, max, seconds);

// Gives back one claimed attempt.
export const release = (key: string) => db.rateLimits.release(key);

// Whether claim would succeed, without using anything up.
export const isAvailable = async (key: string, max: number) =>
  max >= 1 && db.rateLimits.isAvailable(key, max);
