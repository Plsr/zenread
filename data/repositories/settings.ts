import { db } from "@/data/db";

export const getShowCounts = async (userId: string) =>
  (await db.userSettings.find(userId))?.show_counts ?? true;

export const setShowCounts = (userId: string, show: boolean) =>
  db.userSettings.setShowCounts(userId, show);
