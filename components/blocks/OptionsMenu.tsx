"use client";

import { EllipsisHorizontalIcon } from "@heroicons/react/16/solid";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import { type ReactNode, useState } from "react";
import { closeFeeds, firstVisible } from "@/lib/focus";
import type { Result } from "@/lib/types";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { ActionForm, ConfirmDialog } from "../ui/form";
import { Field, Input } from "../ui/input";

type Option = { label: string; title: ReactNode; description: string } & (
  | { kind: "form"; form: (close: () => void) => ReactNode }
  // On success the feed or folder leaves the page, and this with it.
  | { kind: "confirm"; submit: string; pendingLabel: string; action: () => Promise<Result> }
);

export const renameOption = (
  { title, description, name }: { title: string; description: string; name: string },
  action: (formData: FormData) => Promise<Result>
): Option => ({
  kind: "form",
  label: "Rename",
  title,
  description,
  form: (close) => (
    <ActionForm action={action} onSuccess={close} submit="Save" pendingLabel="Saving…">
      {(invalid) => (
        <Field id="newName" label="Name">
          <Input
            id="newName"
            name="name"
            dir="auto"
            required
            maxLength={200}
            autoComplete="off"
            defaultValue={name}
            {...invalid}
          />
        </Field>
      )}
    </ActionForm>
  ),
});

// The "…" button of a feed or folder; each option opens a dialog.
export const OptionsMenu = ({
  id,
  name,
  options,
}: {
  id: string; // unique on the page
  name: string;
  options: Option[];
}) => {
  const [open, setOpen] = useState<string | null>(null);
  const buttonId = `menu-button-${id}`;
  const close = () => setOpen(null);

  return (
    <>
      <Menu>
        <MenuTrigger
          id={buttonId}
          aria-label={`Options for ${name}`}
          title="Options"
          render={
            <Button
              variant="ghost"
              size="icon"
              className="size-9 shrink-0 text-muted-foreground hover:bg-background/50 focus-visible:ring-inset focus-visible:ring-offset-0 data-open:bg-background/50"
            />
          }
        >
          <EllipsisHorizontalIcon className="size-4" />
        </MenuTrigger>
        <MenuContent
          align="end"
          sideOffset={2}
          className="min-w-40 rounded-md border bg-popover p-1 text-popover-foreground shadow-sheet outline-hidden transition-opacity duration-150 data-ending-style:opacity-0"
        >
          {options.map(({ label }) => (
            <MenuItem
              key={label}
              onSelect={() => {
                closeFeeds();
                setOpen(label);
              }}
              className="flex h-10 cursor-pointer items-center rounded-sm px-3 text-sm font-medium outline-hidden data-highlighted:bg-accent"
            >
              {label}
            </MenuItem>
          ))}
        </MenuContent>
      </Menu>

      {options.map(({ label, title, description, ...option }) => {
        const dialog = {
          title,
          description,
          open: open === label,
          onOpenChange: close,
          finalFocus: () => firstVisible(buttonId, "feeds", "feeds-button"),
        };
        return option.kind === "confirm" ? (
          <ConfirmDialog key={label} {...dialog} {...option} />
        ) : (
          <Dialog key={label} {...dialog}>
            {option.form(close)}
          </Dialog>
        );
      })}
    </>
  );
};
