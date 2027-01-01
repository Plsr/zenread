"use client";

import { ChevronDownIcon } from "@heroicons/react/16/solid";
import { useParams } from "next/navigation";
import type { ComponentProps, ReactNode } from "react";
import { removeFolder, renameFolder, setFolderCollapsed } from "@/actions";
import { withoutHidden } from "@/lib/list";
import type { SidebarFolder as Folder } from "@/lib/types";
import { cn } from "@/lib/utils";
import { attempt } from "../ui/form";
import { OptionsMenu, renameOption } from "./OptionsMenu";
import { SidebarLink } from "./SidebarLink";

const FolderMenu = ({ id, name }: Pick<Folder, "id" | "name">) => {
  const isOpen = withoutHidden(String(useParams().listId)) === `folder-${id}`;

  return (
    <OptionsMenu
      id={`folder-${id}`}
      name={name}
      options={[
        renameOption(
          { title: "Rename folder", description: "Its feeds stay in it.", name },
          (formData) => renameFolder(id, formData)
        ),
        {
          kind: "confirm",
          label: "Delete",
          title: (
            <>
              Delete “<bdi>{name}</bdi>”?
            </>
          ),
          description: "Its feeds stay in your list, outside of any folder.",
          submit: "Delete folder",
          pendingLabel: "Deleting…",
          action: () => removeFolder(id, isOpen),
        },
      ]}
    />
  );
};

export const SidebarFolder = ({
  folder: { id, name, unread, warning, collapsed },
  className,
  children,
  ...dropTarget
}: ComponentProps<"li"> & {
  folder: Omit<Folder, "feeds">;
  children: ReactNode; // the feeds
}) => (
  <li {...dropTarget} className={cn("relative", className)}>
    {/* Beside the summary, not in it: links and buttons do not belong there. */}
    <div className="absolute top-0 right-9 left-0 flex items-center">
      <SidebarLink list={`folder-${id}`} name={name} unread={unread} warning={warning} isFolder />
      <FolderMenu id={id} name={name} />
    </div>
    <details open={!collapsed} className="group/folder">
      <summary
        aria-label={`Feeds in ${name}`}
        onClick={({ currentTarget }) => {
          const wasOpen = currentTarget.closest("details")?.open ?? false;
          void attempt(() => setFolderCollapsed(id, wasOpen));
        }}
        className="ml-auto flex size-9 cursor-pointer list-none items-center justify-center rounded-md text-muted-foreground -outline-offset-2 hover:bg-background/40 [&::-webkit-details-marker]:hidden"
      >
        <ChevronDownIcon className="size-4 -rotate-90 group-open/folder:rotate-0" />
      </summary>
      <ul className="ml-3 flex flex-col gap-1 border-l border-foreground/20 py-1 pl-1">
        {children}
      </ul>
    </details>
  </li>
);
