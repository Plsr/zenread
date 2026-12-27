import { db } from "@/lib/db";

export const HOUR = 60 * 60; // seconds
export const DAY = 24 * HOUR;

// Uses up one of max attempts per window, false if none is left.
export const claim = (key: string, max: number, seconds: number) =>
  db.rateLimits.claim(key, max, seconds);

export const removeExpiredLimits = () => db.rateLimits.removeExpired();
