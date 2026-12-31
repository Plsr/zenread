"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { moveChannel, removeChannel, renameChannel, setDisplay } from "@/actions";
import { withoutHidden } from "@/lib/list";
import type { SidebarFeed } from "@/lib/types";
import { ActionForm } from "../ui/form";
import { Field, Input, Select } from "../ui/input";
import { OptionsMenu, renameOption } from "./OptionsMenu";

type Folders = { folderId: number | null; folders: { id: number; name: string }[] };
type FormProps = { id: number; onSuccess: () => void };

const MoveForm = ({ id, folderId, folders, onSuccess }: FormProps & Folders) => {
  const [folder, setFolder] = useState(folders.length === 0 ? "new" : String(folderId ?? ""));

  return (
    <ActionForm
      action={(formData) => moveChannel(id, formData)}
      onSuccess={onSuccess}
      submit="Move"
      pendingLabel="Moving…"
    >
      <Field id="folder" label="Folder">
        <Select
          id="folder"
          name="folder"
          value={folder}
          onChange={(event) => setFolder(event.target.value)}
        >
          <option value="">No folder</option>
          {folders.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
          <option value="new">New folder…</option>
        </Select>
      </Field>
      {folder === "new" && (
        <Field id="folderName" label="Name of the new folder">
          <Input id="folderName" name="name" dir="auto" required maxLength={200} autoComplete="off" />
        </Field>
      )}
    </ActionForm>
  );
};

const DisplayForm = ({
  id,
  inAll,
  hideAfterDays,
  onSuccess,
}: FormProps & Pick<SidebarFeed, "inAll" | "hideAfterDays">) => (
  <ActionForm
    action={(formData) => setDisplay(id, formData)}
    onSuccess={onSuccess}
    submit="Save"
    pendingLabel="Saving…"
  >
    <label className="flex items-center gap-2 text-sm font-medium">
      <input
        type="checkbox"
        name="inAll"
        defaultChecked={inAll}
        className="size-4 accent-foreground"
      />
      Show its articles in All
    </label>
    <Field id="days" label="Hide unread articles after this many days">
      <Input
        id="days"
        name="days"
        type="number"
        inputMode="numeric"
        min={1}
        max={9999}
        placeholder="Never"
        defaultValue={hideAfterDays ?? ""}
        aria-describedby="days-hint"
      />
      <p id="days-hint" className="text-sm text-muted-foreground">
        Leave it empty to never hide any. Hidden articles are not deleted, and the feed says how
        many there are.
      </p>
    </Field>
  </ActionForm>
);

export const FeedMenu = ({ feed, ...folders }: { feed: SidebarFeed } & Folders) => {
  const { id, name } = feed;
  const isOpen = withoutHidden(String(useParams().listId)) === String(id);
  const quoted = (
    <>
      “<bdi>{name}</bdi>”
    </>
  );

  return (
    <OptionsMenu
      id={`feed-${id}`}
      name={name}
      options={[
        renameOption(
          { title: "Rename feed", description: "Only you see this name.", name },
          (formData) => renameChannel(id, formData)
        ),
        {
          kind: "form",
          label: "Move to folder",
          title: <>Move {quoted}</>,
          description: "A feed can be in one folder.",
          form: (close) => <MoveForm id={id} {...folders} onSuccess={close} />,
        },
        {
          kind: "form",
          label: "Show and hide",
          title: <>Show and hide {quoted}</>,
          description: "For feeds that post more than you want to read.",
          form: (close) => <DisplayForm {...feed} onSuccess={close} />,
        },
        {
          kind: "confirm",
          label: "Remove",
          title: <>Remove {quoted}?</>,
          description:
            "It disappears from your list. Articles you saved stay saved. You can add the feed again at any time.",
          submit: "Remove feed",
          pendingLabel: "Removing…",
          action: () => removeChannel(id, isOpen),
        },
      ]}
    />
  );
};
