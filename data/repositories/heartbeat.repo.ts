import { db } from "@/lib/db";

// Tells from outside whether the refresh loop still runs.
export const beat = () => db.heartbeat.beat();

export const isBeating = () => db.heartbeat.isRecent();
