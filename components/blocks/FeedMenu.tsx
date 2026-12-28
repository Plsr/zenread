"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import {
  moveChannel,
  removeChannel,
  renameChannel,
  setDisplay,
} from "@/actions";
import { withoutHidden } from "@/lib/list";
import { DialogFooter } from "../ui/dialog";
import { Input } from "../ui/input";
import {
  ConfirmForm,
  FormError,
  OptionsMenu,
  RenameForm,
  SubmitButton,
  useSubmit,
} from "./OptionsMenu";

type Props = {
  id: number;
  name: string;
  folderId: number | null;
  folders: { id: number; name: string }[];
  inAll: boolean;
  hideAfterDays: number | null;
};

const MoveForm = ({
  id,
  folderId,
  folders,
  onSuccess,
}: Pick<Props, "id" | "folderId" | "folders"> & { onSuccess: () => void }) => {
  const [folder, setFolder] = useState(
    folders.length === 0 ? "new" : String(folderId ?? "")
  );
  const { error, isPending, onSubmit } = useSubmit(
    moveChannel.bind(null, id),
    onSuccess
  );

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <div className="grid gap-2">
        <label htmlFor="folder" className="text-sm font-medium">
          Folder
        </label>
        <select
          id="folder"
          name="folder"
          value={folder}
          onChange={(event) => setFolder(event.target.value)}
          className="h-10 w-full rounded-md border border-input bg-background px-3 text-base ring-offset-background focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 md:text-sm"
        >
          <option value="">No folder</option>
          {folders.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
          <option value="new">New folder…</option>
        </select>
      </div>
      {folder === "new" && (
        <div className="grid gap-2">
          <label htmlFor="folderName" className="text-sm font-medium">
            Name of the new folder
          </label>
          <Input
            id="folderName"
            name="name"
            dir="auto"
            required
            maxLength={200}
            autoComplete="off"
          />
        </div>
      )}
      <FormError>{error}</FormError>
      <DialogFooter>
        <SubmitButton isPending={isPending}>
          {isPending ? "Moving…" : "Move"}
        </SubmitButton>
      </DialogFooter>
    </form>
  );
};

const DisplayForm = ({
  id,
  inAll,
  hideAfterDays,
  onSuccess,
}: Pick<Props, "id" | "inAll" | "hideAfterDays"> & { onSuccess: () => void }) => {
  const { error, isPending, onSubmit } = useSubmit(
    setDisplay.bind(null, id),
    onSuccess
  );

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          name="inAll"
          defaultChecked={inAll}
          className="size-4 accent-foreground"
        />
        Show its articles in All
      </label>
      <div className="grid gap-2">
        <label htmlFor="days" className="text-sm font-medium">
          Hide unread articles after this many days
        </label>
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
          Leave it empty to never hide any. Hidden articles are not deleted, and
          the feed says how many there are.
        </p>
      </div>
      <FormError>{error}</FormError>
      <DialogFooter>
        <SubmitButton isPending={isPending}>
          {isPending ? "Saving…" : "Save"}
        </SubmitButton>
      </DialogFooter>
    </form>
  );
};

export const FeedMenu = ({
  id,
  name,
  folderId,
  folders,
  inAll,
  hideAfterDays,
}: Props) => {
  const isOpen = withoutHidden(String(useParams().listId)) === String(id);

  return (
    <OptionsMenu
      id={`feed-${id}`}
      name={name}
      options={[
        {
          label: "Rename",
          title: "Rename feed",
          description: "Only you see this name.",
          form: (close) => (
            <RenameForm
              action={renameChannel.bind(null, id)}
              name={name}
              onSuccess={close}
            />
          ),
        },
        {
          label: "Move to folder",
          title: (
            <>
              Move “<bdi>{name}</bdi>”
            </>
          ),
          description: "A feed can be in one folder.",
          form: (close) => (
            <MoveForm
              id={id}
              folderId={folderId}
              folders={folders}
              onSuccess={close}
            />
          ),
        },
        {
          label: "Show and hide",
          title: (
            <>
              Show and hide “<bdi>{name}</bdi>”
            </>
          ),
          description: "For feeds that post more than you want to read.",
          form: (close) => (
            <DisplayForm
              id={id}
              inAll={inAll}
              hideAfterDays={hideAfterDays}
              onSuccess={close}
            />
          ),
        },
        {
          label: "Remove",
          title: (
            <>
              Remove “<bdi>{name}</bdi>”?
            </>
          ),
          description:
            "It disappears from your list. Articles you saved stay saved. You can add the feed again at any time.",
          isAlert: true,
          form: () => (
            <ConfirmForm
              action={() => removeChannel(id, isOpen)}
              label="Remove feed"
              pendingLabel="Removing…"
            />
          ),
        },
      ]}
    />
  );
};
