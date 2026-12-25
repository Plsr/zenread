import { decode } from "he";
import { sanitizeArticle } from "@/lib/sanitize";
import styles from "./ItemContent.module.css";

type Props = {
  content: string | null; // as the feed sent it, null if too long
  baseUrl: string; // for relative links and images
};

// By majority, not dir="auto": that goes by the first letter, so a Latin byline
// would flip a whole Hebrew or Arabic article. The beginning is enough, and
// counting all letters of a very long article would block the server.
const direction = (html: string) => {
  const text = decode(
    html.slice(0, 50_000).replace(/<(pre|code)\b[\s\S]*?<\/\1>|<[^>]*>/gi, "")
  );
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  const rtl =
    text.match(
      /(?=\p{L})[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/gu
    )?.length ?? 0;

  return rtl > letters / 2 ? "rtl" : "ltr";
};

export const ItemContent = ({ content, baseUrl }: Props) => {
  const html = content === null ? null : sanitizeArticle(content, baseUrl);

  if (html === null) {
    return (
      <p className="text-sm text-muted-foreground">
        This article is too long to show here. Open the original to read it.
      </p>
    );
  }

  return (
    <div
      dir={direction(html)}
      className={styles.itemContent}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};
