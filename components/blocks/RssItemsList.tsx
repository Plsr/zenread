import type { ListDetails } from "@/lib/types";
import { ItemsList } from "./ItemsList";
import { RetryFeed } from "./RetryFeed";

export const Message = ({ children }: { children: React.ReactNode }) => (
  <p className="p-4 text-sm text-muted-foreground">{children}</p>
);

export const RssItemsList = async ({
  listId,
  list: loading,
}: {
  listId: string;
  list: Promise<ListDetails | null>; // null if the user has no such list
}) => {
  const list = await loading;

  if (!list) {
    return (
      <Message>
        {listId.startsWith("folder-") ? "Folder" : "Feed"} not found.
      </Message>
    );
  }

  const { problem, leftOut, ...rest } = list;

  return (
    <ItemsList
      listId={listId}
      {...rest}
      notice={
        problem ? (
          <div className="border-b bg-muted px-4 py-3 text-sm wrap-anywhere">
            <p className="font-medium">This feed is not updating</p>
            <p className="mb-2 text-muted-foreground">
              {problem.reason}.{" "}
              {problem.lastWorked
                ? `It last worked ${problem.lastWorked}.`
                : "It has never worked."}
            </p>
            <RetryFeed channelId={problem.channelId} />
          </div>
        ) : (
          leftOut && (
            <div className="border-b bg-muted px-4 py-3 text-sm">
              <p className="font-medium">Some new articles are missing</p>
              <p className="text-muted-foreground">{leftOut}.</p>
            </div>
          )
        )
      }
    />
  );
};
