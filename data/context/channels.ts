import { cache } from "react";
import { listChannels } from "@/data/repositories/channels.repo";
import { listFolders } from "@/data/repositories/folders.repo";

// Once per request, though layouts and their page all ask.
export const getChannels = cache(listChannels);
export const getFolders = cache(listFolders);
