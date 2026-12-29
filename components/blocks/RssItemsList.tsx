import type { ListDetails } from "@/lib/types";
import { ItemsList } from "./ItemsList";
import type { ListStatus } from "./ListPane";
import { RetryFeed } from "./RetryFeed";

export const Message = ({ children }: { children: React.ReactNode }) => (
  <p className="py-4 pr-4 pl-7 text-sm text-muted-foreground">{children}</p>
);

export const RssItemsList = ({
  listId,
  details,
  status,
}: {
  listId: string;
  details: ListDetails;
  status: ListStatus;
}) => {
  const { problem, leftOut, ...rest } = details;

  return (
    <ItemsList
      listId={listId}
      {...rest}
      details={details}
      status={status}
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
