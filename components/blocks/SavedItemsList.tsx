import type { SavedItem } from "@/data/types";
import { feedName, ItemDate, itemTitle } from "./feed";
import { ItemLink } from "./ItemLink";
import { Message } from "./RssItemsList";

// No unread marks or numbers here: this is not a to-do list.
export const SavedItemsList = async ({
  items: loading,
}: {
  items: Promise<SavedItem[]>;
}) => {
  const items = await loading;

  return (
    <>
      <h2 className="border-b px-4 py-3 text-sm font-semibold">Saved</h2>
      {items.length === 0 && (
        <Message>
          Nothing saved yet. Use “Save” on an article to keep it here.
        </Message>
      )}
      <ul className="min-h-0 flex-1 divide-y overflow-y-auto overscroll-contain">
        {items.map((item) => (
          <li key={item.id}>
            <ItemLink list="saved" itemId={item.id}>
              <p className="mb-1 truncate text-xs text-foreground/70">
                <bdi>{feedName(item)}</bdi>
              </p>
              <h3 dir="auto" className="mb-1 text-sm font-medium leading-snug">
                {itemTitle(item)}
              </h3>
              <ItemDate item={item} />
              {item.excerpt && (
                <p dir="auto" className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">
                  {item.excerpt}
                </p>
              )}
            </ItemLink>
          </li>
        ))}
      </ul>
    </>
  );
};
