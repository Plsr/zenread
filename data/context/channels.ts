import { cache } from "react";
import { listChannels } from "@/data/repositories/channels.repo";
import { listFolders } from "@/data/repositories/folders.repo";
import { getMuted } from "./mutes";

// Once per request, though layouts and their page all ask.
export const getChannels = cache(async (userId: string) => {
  // Without unread counts if the muted words take too long; the lists say why.
  const muted = await getMuted(userId);
  return listChannels(userId, typeof muted === "string" ? null : muted);
});
export const getFolders = cache(listFolders);
