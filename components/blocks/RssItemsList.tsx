import type { ListDetails, MutedError, Result } from "@/lib/types";
import { mutedErrors } from "@/lib/util/mutedErrors";
import { ItemsList } from "./ItemsList";
import { RetryFeed } from "./RetryFeed";

export const Message = ({ children }: { children: React.ReactNode }) => (
  <p className="py-4 pr-4 pl-7 text-sm text-muted-foreground">{children}</p>
);

export const RssItemsList = async ({
  listId,
  list: loading,
}: {
  listId: string;
  list: Promise<Result<ListDetails, "list-not-found" | MutedError>>;
}) => {
  const { data, error } = await loading;

  if (error) {
    return (
      <Message>
        {error === "list-not-found"
          ? `${listId.startsWith("folder-") ? "Folder" : "Feed"} not found.`
          : mutedErrors[error]}
      </Message>
    );
  }

  const { problem, leftOut, ...rest } = data;

  return (
    <ItemsList
      listId={listId}
      {...rest}
      notice={
        problem ? (
          <div className="border-b bg-muted pr-4 pl-7 py-3 text-sm wrap-anywhere">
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
            <div className="border-b bg-muted pr-4 pl-7 py-3 text-sm">
              <p className="font-medium">Some new articles are missing</p>
              <p className="text-muted-foreground">{leftOut}.</p>
            </div>
          )
        )
      }
    />
  );
};
