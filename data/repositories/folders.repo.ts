import { db, isDuplicate } from "@/lib/db";

export const listFolders = (userId: string) => db.folders.list(userId);

// Returns false if another folder has this name.
export const renameFolder = async (userId: string, id: number, name: string) => {
  try {
    await db.folders.rename(userId, id, name);
    return true;
  } catch (error) {
    if (isDuplicate(error)) return false;
    throw error;
  }
};

export const removeFolder = (userId: string, id: number) =>
  db.folders.remove(userId, id);

export const setFolderCollapsed = (userId: string, id: number, collapsed: boolean) =>
  db.folders.setCollapsed(userId, id, collapsed);
