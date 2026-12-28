import { getUserId } from "@/data/context/session";
import { addMute } from "@/data/repositories/mutes.repo";
import type { Result } from "@/lib/types";

const MAX_LENGTH = 100;

// Without a channel, the word is muted in all feeds.
export const mute = async (
  text: string,
  channelId: number | null
): Promise<
  Result<
    null,
    | "unauthenticated"
    | "word-too-long"
    | "no-word"
    | "not-followed"
    | "too-many"
    | "too-long"
    | "failed"
  >
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  // Postgres refuses control characters and halves of characters.
  const word = text
    .toWellFormed()
    .normalize("NFC")
    .replace(/[\s\p{Cc}]+/gu, " ")
    .trim();
  if (word.length > MAX_LENGTH) return { error: "word-too-long" };

  try {
    const result = await addMute(userId, word, channelId);
    return result === "added" ? { data: null } : { error: result };
  } catch (error) {
    console.error("Failed to mute", error);
    return { error: "failed" };
  }
};
