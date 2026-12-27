import { refreshDue } from "@/data/context/refresh";
import { getUserId } from "@/data/context/session";
import { DAY } from "@/data/context/visitor";
import { importChannel, listChannels } from "@/data/repositories/channels.repo";
import { claim } from "@/data/repositories/limits.repo";
import { parseAddress } from "@/lib/feeds/discover";
import { LoadError } from "@/lib/feeds/LoadError";
import { parseOpml } from "@/lib/feeds/opml";
import type { ImportResult, Result } from "@/lib/types";

// More than anyone follows; keeps one file from occupying the database.
const MAX_IMPORT = 1_000;

// Row by row and without a transaction: a bad entry stops nothing, and parallel
// imports cannot deadlock on the feeds they share. If the file cannot be read,
// the error is the reason, written for the user.
export const importOpml = async (
  file: Buffer
): Promise<
  Result<
    ImportResult,
    "unauthenticated" | "too-many-imports" | "failed" | LoadError["message"]
  >
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  try {
    const subscriptions = parseOpml(file);
    // Otherwise importing and removing lists would make the server load feeds
    // without end.
    if (!(await claim(`import:${userId}`, 10, DAY))) {
      return { error: "too-many-imports" };
    }

    const known = new Set((await listChannels(userId, null)).map(({ url }) => url));
    const result: ImportResult = { added: 0, skipped: 0, overLimit: 0, invalid: [] };
    let full = false;

    for (const { title, url: address, folder } of subscriptions) {
      const url = parseAddress(address);
      if (!url) {
        result.invalid.push(title || address || "Untitled");
        continue;
      }
      if (known.has(url.href)) {
        result.skipped++;
        continue;
      }
      full ||= result.added >= MAX_IMPORT;
      if (full) {
        result.overLimit++;
        continue;
      }

      const name = title.slice(0, 200) || url.host;
      // There is one level of folders here, so the outermost one counts.
      const folderName = folder[0]?.slice(0, 200).trim() ?? "";
      switch (await importChannel(userId, url.href, name, folderName)) {
        case "added":
          known.add(url.href);
          result.added++;
          break;
        case "exists":
          known.add(url.href);
          result.skipped++;
          break;
        case "full":
          full = true;
          result.overLimit++;
          break;
        case "invalid":
          result.invalid.push(title || address);
      }
    }

    void refreshDue(); // the articles arrive in the background
    return { data: result };
  } catch (error) {
    if (error instanceof LoadError) return { error: error.message };
    console.error("Failed to import feeds", error);
    return { error: "failed" };
  }
};
