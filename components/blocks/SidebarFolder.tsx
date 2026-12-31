"use client";

import { ChevronDownIcon } from "@heroicons/react/16/solid";
import { useParams } from "next/navigation";
import { type HTMLAttributes, useRef } from "react";
import { removeFolder, renameFolder, setFolderCollapsed } from "@/actions";
import { withoutHidden } from "@/lib/list";
import type { SidebarFolder as Folder } from "@/lib/types";
import { ConfirmForm, OptionsMenu, RenameForm } from "./OptionsMenu";
import { SidebarLink } from "./SidebarLink";

const FolderMenu = ({ id, name }: Pick<Folder, "id" | "name">) => {
  const isOpen = withoutHidden(String(useParams().listId)) === `folder-${id}`;

  return (
    <OptionsMenu
      id={`folder-${id}`}
      name={name}
      options={[
        {
          label: "Rename",
          title: "Rename folder",
          description: "Its feeds stay in it.",
          form: (close) => (
            <RenameForm
              action={renameFolder.bind(null, id)}
              name={name}
              onSuccess={close}
            />
          ),
        },
        {
          label: "Delete",
          title: (
            <>
              Delete “<bdi>{name}</bdi>”?
            </>
          ),
          description: "Its feeds stay in your list, outside of any folder.",
          isAlert: true,
          form: () => (
            <ConfirmForm
              action={() => removeFolder(id, isOpen)}
              label="Delete folder"
              pendingLabel="Deleting…"
            />
          ),
        },
      ]}
    />
  );
};

export const SidebarFolder = ({
  folder,
  dropTarget: { className = "", ...dropTarget },
  children,
}: {
  folder: Omit<Folder, "feeds">;
  dropTarget: HTMLAttributes<HTMLLIElement>; // see SidebarFeeds
  children: React.ReactNode; // the feeds
}) => {
  const { id, name, unread, warning } = folder;
  const collapsed = useRef(folder.collapsed);

  return (
    <li {...dropTarget} className={`relative ${className}`}>
      {/* Beside the summary, not in it: links and buttons do not belong there. */}
      <div className="absolute top-0 right-9 left-0 flex items-center">
        <SidebarLink
          list={`folder-${id}`}
          name={name}
          unread={unread}
          warning={warning}
          isFolder
        />
        <FolderMenu id={id} name={name} />
      </div>
      <details
        open={!folder.collapsed}
        // Also fires when the page loads with it open.
        onToggle={(event) => {
          if (event.currentTarget.open !== collapsed.current) return;
          collapsed.current = !event.currentTarget.open;
          void setFolderCollapsed(id, collapsed.current).catch(() => {});
        }}
        className="group/folder"
      >
        <summary
          aria-label={`Feeds in ${name}`}
          className="ml-auto flex size-9 cursor-pointer list-none items-center justify-center rounded-md text-muted-foreground -outline-offset-2 hover:bg-background/50 [&::-webkit-details-marker]:hidden"
        >
          <ChevronDownIcon className="size-4 -rotate-90 group-open/folder:rotate-0" />
        </summary>
        <ul className="ml-3 flex flex-col gap-1 border-l border-foreground/20 py-1 pl-1">{children}</ul>
      </details>
    </li>
  );
};
