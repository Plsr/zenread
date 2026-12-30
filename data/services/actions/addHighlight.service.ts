import { getUserId } from "@/data/context/session";
import { addHighlight as insertHighlight } from "@/data/repositories/highlights.repo";
import { cleanText, isId, MAX_LENGTH } from "@/lib/util/highlightInput";
import type { Result } from "@/lib/types";

export const addHighlight = async (
  itemId: number,
  highlight: { quote: string; position: number; note: string },
  replaces: number[]
): Promise<
  Result<
    { id: number; saved: boolean; wasSaved: boolean },
    | "unauthenticated"
    | "article-not-found"
    | "empty"
    | "quote-too-long"
    | "note-too-long"
    | "no-room"
    | "failed"
  >
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  const quote = cleanText(highlight.quote);
  const note = cleanText(highlight.note);
  const { position } = highlight;
  if (!isId(itemId)) return { error: "article-not-found" };
  if (!quote && !note) return { error: "empty" };
  if (quote.length > MAX_LENGTH) return { error: "quote-too-long" };
  if (note.length > MAX_LENGTH) return { error: "note-too-long" };

  try {
    const result = await insertHighlight(
      userId,
      itemId,
      { quote, note, position: isId(position) ? position : 0 },
      Array.isArray(replaces) ? replaces.filter(isId) : []
    );
    if (result === "gone") return { error: "article-not-found" };
    if (result === "full") return { error: "no-room" };
    return { data: result };
  } catch (error) {
    console.error("Failed to add highlight", error);
    return { error: "failed" };
  }
};
