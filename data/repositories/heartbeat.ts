import { db } from "@/data/db";

// Tells from outside whether the refresh loop still runs.
export const beat = () => db.heartbeat.beat();
