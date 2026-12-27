import type { ArticleDetails } from "@/lib/types";
import styles from "./ItemContent.module.css";

export const ItemContent = ({ body }: Pick<ArticleDetails, "body">) => {
  if (body === null) {
    return (
      <p className="text-sm text-muted-foreground">
        This article is too long to show here. Open the original to read it.
      </p>
    );
  }

  return (
    <div
      dir={body.direction}
      className={styles.itemContent}
      dangerouslySetInnerHTML={{ __html: body.html }}
    />
  );
};
