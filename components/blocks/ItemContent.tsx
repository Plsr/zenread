import { decode } from "he";
import styles from "./ItemContent.module.css";

type Props = {
  content?: string;
};

// By majority, not dir="auto": that goes by the first letter, so a Latin byline
// would flip a whole Hebrew or Arabic article.
const direction = (html: string) => {
  const text = decode(
    html.replace(/<(pre|code|script|style|template)\b[\s\S]*?<\/\1>|<[^>]*>/gi, "")
  );
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  const rtl =
    text.match(
      /(?=\p{L})[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/gu
    )?.length ?? 0;

  return rtl > letters / 2 ? "rtl" : "ltr";
};

export const ItemContent = ({ content }: Props) => {
  if (!content) {
    return null;
  }

  return (
    <div
      dir={direction(content)}
      className={styles.itemContent}
      dangerouslySetInnerHTML={{ __html: content }}
    />
  );
};
