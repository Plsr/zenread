"use client";

import { unstable_rethrow, useParams } from "next/navigation";
import { useState, useTransition } from "react";
import { moveChannel, removeChannel, renameChannel } from "@/actions";
import { DialogFooter } from "../ui/dialog";
import { Input } from "../ui/input";
import {
  ConfirmForm,
  FormError,
  OptionsMenu,
  RenameForm,
  SubmitButton,
} from "./OptionsMenu";

type Props = {
  id: number;
  name: string;
  folderId: number | null;
  folders: { id: number; name: string }[];
};

const MoveForm = ({
  id,
  folderId,
  folders,
  onSuccess,
}: Omit<Props, "name"> & { onSuccess: () => void }) => {
  const [folder, setFolder] = useState(
    folders.length === 0 ? "new" : String(folderId ?? "")
  );
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  return (
    <form
      // Not a form action: React would reset the choice after an error.
      onSubmit={(event) => {
        event.preventDefault();
        if (isPending) return;
        const formData = new FormData(event.currentTarget);
        startTransition(async () => {
          const message = await moveChannel(id, formData).catch((error) => {
            unstable_rethrow(error); // the redirect to sign in
            return "Could not move the feed";
          });
          setError(message);
          if (!message) onSuccess();
        });
      }}
      className="grid gap-4"
    >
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

export const FeedMenu = ({ id, name, folderId, folders }: Props) => {
  const isOpen = useParams().listId === String(id);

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
            />
          ),
        },
      ]}
    />
  );
};
