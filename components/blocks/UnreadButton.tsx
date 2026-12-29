"use client";

import { EnvelopeIcon } from "@heroicons/react/24/outline";
import { unstable_rethrow } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { markUnread } from "@/actions";
import { report } from "@/lib/itemChange";
import { ActionButton } from "./ActionButton";

type Props = {
  list: string; // to go back to
  itemId: number;
  bar?: boolean;
};

export const UnreadButton = ({ list, itemId, bar }: Props) => {
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  const leaving = useRef(false);

  // It closes the article, so focus moves to its place in the list.
  useEffect(
    () => () => {
      if (leaving.current) document.getElementById(`item-${itemId}`)?.focus();
    },
    [itemId]
  );

  return (
    <ActionButton
      action="mark-unread"
      label="Mark as unread"
      bar={bar}
      pending={pending}
      error={failed ? "That did not work. Try again" : ""}
      onClick={() => {
        leaving.current = true;
        report(itemId, { read: false });
        setFailed(false);
        startTransition(async () => {
          try {
            await markUnread(list, itemId);
          } catch (error) {
            unstable_rethrow(error); // the redirect
            leaving.current = false;
            report(itemId, { read: true });
            setFailed(true);
          }
        });
      }}
    >
      <EnvelopeIcon className={bar ? "size-5" : "size-4"} strokeWidth={bar ? 1.75 : 2} />
    </ActionButton>
  );
};
