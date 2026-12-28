"use client"

import * as React from "react"
import * as Alert from "@ui-sdk/react/alert-dialog"
import * as Modal from "@ui-sdk/react/dialog"
import { X } from "lucide-react"

import { cn } from "@/lib/utils"

const noSubscribe = () => () => {}

// In the body: dialogs opened from the feeds would be hidden with them.
const useBody = () =>
  React.useSyncExternalStore(
    noSubscribe,
    () => document.body,
    () => null
  )

const Dialog = (props: Modal.DialogProps) => (
  <Modal.Dialog container={useBody()} {...props} />
)

const AlertDialog = (props: Alert.AlertDialogProps) => (
  <Alert.AlertDialog container={useBody()} {...props} />
)

const DialogTrigger = Modal.DialogTrigger
const DialogClose = Modal.DialogClose
const AlertDialogClose = Alert.AlertDialogClose

const backdropClass =
  "fixed inset-0 z-50 bg-black/40 transition-opacity duration-200 data-starting-style:opacity-0 data-ending-style:opacity-0"

const contentClass =
  "sheet fixed inset-0 z-50 m-auto grid h-fit max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg gap-4 overflow-y-auto overscroll-contain rounded-md p-6 text-foreground outline-hidden transition-[opacity,scale] duration-200 ease-out data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-150 motion-safe:data-starting-style:scale-98 motion-safe:data-ending-style:scale-99"

const closeClass =
  "absolute top-3 right-3 flex size-8 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-2"

const closeContent = (
  <>
    <X aria-hidden className="size-4" />
    <span className="sr-only">Close</span>
  </>
)

type ContentProps = Pick<
  Modal.DialogContentProps,
  "initialFocus" | "finalFocus"
> & {
  className?: string
  children: React.ReactNode
}

const DialogContent = ({ className, children, ...props }: ContentProps) => (
  <>
    <Modal.DialogBackdrop className={backdropClass} />
    <Modal.DialogContent className={cn(contentClass, className)} {...props}>
      {children}
      <Modal.DialogClose className={closeClass}>{closeContent}</Modal.DialogClose>
    </Modal.DialogContent>
  </>
)

// Asks a question: a press outside does not close it, and Cancel has the focus.
const AlertDialogContent = ({ className, children, ...props }: ContentProps) => (
  <>
    <Alert.AlertDialogBackdrop className={backdropClass} />
    <Alert.AlertDialogContent className={cn(contentClass, className)} {...props}>
      {children}
    </Alert.AlertDialogContent>
  </>
)

const DialogHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex flex-col space-y-1.5 pr-6 text-start",
      className
    )}
    {...props}
  />
)
DialogHeader.displayName = "DialogHeader"

const DialogFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
      className
    )}
    {...props}
  />
)
DialogFooter.displayName = "DialogFooter"

const titleClass = "font-serif text-xl font-semibold leading-tight wrap-anywhere"
const descriptionClass = "text-sm text-muted-foreground"

const DialogTitle = ({ children }: { children: React.ReactNode }) => (
  <Modal.DialogTitle className={titleClass}>{children}</Modal.DialogTitle>
)

const DialogDescription = ({ children }: { children: React.ReactNode }) => (
  <Modal.DialogDescription className={descriptionClass}>
    {children}
  </Modal.DialogDescription>
)

const AlertDialogTitle = ({ children }: { children: React.ReactNode }) => (
  <Alert.AlertDialogTitle className={titleClass}>{children}</Alert.AlertDialogTitle>
)

const AlertDialogDescription = ({ children }: { children: React.ReactNode }) => (
  <Alert.AlertDialogDescription className={descriptionClass}>
    {children}
  </Alert.AlertDialogDescription>
)

export {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
}
