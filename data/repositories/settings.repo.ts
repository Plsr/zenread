import { db } from "@/lib/db";

export const getSettings = async (userId: string) =>
  (await db.userSettings.find(userId)) ?? {
    showCounts: true,
    unreadOnly: false,
    shortcuts: true,
  };

export const setShowCounts = (userId: string, show: boolean) =>
  db.userSettings.set(userId, "showCounts", show);

export const setUnreadOnly = (userId: string, unreadOnly: boolean) =>
  db.userSettings.set(userId, "unreadOnly", unreadOnly);

export const setShortcuts = (userId: string, shortcuts: boolean) =>
  db.userSettings.set(userId, "shortcuts", shortcuts);
