import { getUserId } from "@/data/context/session";
import { setNote as updateNote } from "@/data/repositories/highlights.repo";
import { cleanText, isId, MAX_LENGTH } from "@/lib/util/highlightInput";
import type { Result } from "@/lib/types";

export const setNote = async (
  id: number,
  text: string
): Promise<
  Result<
    null,
    "unauthenticated" | "highlight-not-found" | "note-too-long" | "no-room" | "failed"
  >
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  const note = cleanText(text);
  if (!isId(id)) return { error: "highlight-not-found" };
  if (note.length > MAX_LENGTH) return { error: "note-too-long" };

  try {
    const result = await updateNote(userId, id, note);
    if (result === "gone") return { error: "highlight-not-found" };
    if (result === "full") return { error: "no-room" };
  } catch (error) {
    console.error("Failed to save note", error);
    return { error: "failed" };
  }
  return { data: null };
};
