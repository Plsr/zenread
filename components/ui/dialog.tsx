"use client";

import { XMarkIcon } from "@heroicons/react/16/solid";
import * as Alert from "@ui-sdk/react/alert-dialog";
import * as Modal from "@ui-sdk/react/dialog";
import { type ReactNode, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

type Props = Pick<Modal.DialogContentProps, "initialFocus" | "finalFocus"> & {
  // Asks a question: a press outside does not close it, and Cancel has the focus.
  isAlert?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  className?: string;
  children: ReactNode;
};

const noSubscribe = () => () => {};

const parts = {
  modal: {
    Root: Modal.Dialog,
    Backdrop: Modal.DialogBackdrop,
    Content: Modal.DialogContent,
    Title: Modal.DialogTitle,
    Description: Modal.DialogDescription,
  },
  alert: {
    Root: Alert.AlertDialog,
    Backdrop: Alert.AlertDialogBackdrop,
    Content: Alert.AlertDialogContent,
    Title: Alert.AlertDialogTitle,
    Description: Alert.AlertDialogDescription,
  },
};

export const Dialog = ({
  isAlert = false,
  open,
  onOpenChange,
  title,
  description,
  className,
  children,
  ...focus
}: Props) => {
  // In the body: dialogs opened from the feeds would be hidden with them.
  const body = useSyncExternalStore(
    noSubscribe,
    () => document.body,
    () => null
  );
  const { Root, Backdrop, Content, Title, Description } = parts[isAlert ? "alert" : "modal"];

  return (
    <Root container={body} open={open} onOpenChange={(open) => onOpenChange(open)}>
      <Backdrop className="fixed inset-0 z-50 bg-black/40 transition-opacity duration-200 data-starting-style:opacity-0 data-ending-style:opacity-0" />
      <Content
        className={cn(
          "sheet fixed inset-0 z-50 m-auto grid h-fit max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg gap-4 overflow-y-auto overscroll-contain rounded-md p-6 text-foreground outline-hidden transition-[opacity,scale] duration-200 ease-out data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-150 motion-safe:data-starting-style:scale-98 motion-safe:data-ending-style:scale-99",
          className
        )}
        {...focus}
      >
        <div className="flex flex-col space-y-1.5 pr-6 text-start">
          <Title className="font-serif text-xl font-semibold leading-tight wrap-anywhere">
            {title}
          </Title>
          {description && (
            <Description className="text-sm text-muted-foreground">{description}</Description>
          )}
        </div>
        {children}
        {!isAlert && (
          <Modal.DialogClose className="absolute top-3 right-3 flex size-8 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-2">
            <XMarkIcon aria-hidden className="size-4" />
            <span className="sr-only">Close</span>
          </Modal.DialogClose>
        )}
      </Content>
    </Root>
  );
};
