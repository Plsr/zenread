"use client";

import type * as React from "react";
import {
  ScrollArea as Root,
  ScrollAreaContent,
  ScrollAreaScrollbar,
  ScrollAreaThumb,
  ScrollAreaViewport,
} from "@ui-sdk/react/scroll-area";

import { cn } from "@/lib/utils";

// Fills the rest of a flex column and scrolls natively, with a scrollbar of our
// own above the content. It shows while the pointer is over the area or while it
// scrolls. className is for the area, everything else for what scrolls.
export const ScrollArea = ({
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof ScrollAreaViewport>, "className" | "children"> & {
  className?: string;
  children: React.ReactNode;
}) => (
  <Root className={cn("flex min-h-0 flex-1 flex-col", className)}>
    <ScrollAreaViewport
      className="min-h-0 flex-1 overscroll-contain -outline-offset-2"
      {...props}
    >
      <ScrollAreaContent>{children}</ScrollAreaContent>
    </ScrollAreaViewport>
    <ScrollAreaScrollbar className="group/scrollbar flex w-3 flex-col items-center py-1 opacity-0 transition-opacity duration-200 data-visible:opacity-100">
      <ScrollAreaThumb className="w-1 rounded-full bg-input/60 transition-[width,background-color] group-hover/scrollbar:w-1.5 group-hover/scrollbar:bg-input data-dragging:w-1.5 data-dragging:bg-input forced-colors:bg-[CanvasText]" />
    </ScrollAreaScrollbar>
  </Root>
);
