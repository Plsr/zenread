import { type RefObject, useLayoutEffect, useRef, useState } from "react";
import type { Span } from "@/lib/articleText";
import { edgeOf, rectsOf, toRange, wordAt } from "@/lib/textRange";
import { cn } from "@/lib/utils";

type Props = {
  rootRef: RefObject<HTMLElement | null>; // whose text the span is in
  span: Span;
  // Shows handles to move its ends, for when the browser has none.
  onChange?: (span: Span) => void;
  label: string;
  children: React.ReactNode;
};

// Only an icon, so that little of the article is covered. Larger for fingers.
export const PopoverButton = ({
  label,
  ...props
}: React.ComponentProps<"button"> & { label: string }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    className="inline-flex size-8 items-center justify-center rounded-md align-top -outline-offset-2 hover:bg-foreground/8 pointer-coarse:size-11 [&>svg]:size-4.5 pointer-coarse:[&>svg]:size-5"
    {...props}
  />
);

// One end of the span, to drag to another word.
const Handle = ({
  ref,
  rootRef,
  span,
  edge,
  onChange,
  setMoving,
}: Required<Pick<Props, "rootRef" | "span" | "onChange">> & {
  ref: RefObject<HTMLDivElement | null>;
  edge: "start" | "end";
  setMoving: (moving: boolean) => void;
}) => {
  const grabbed = useRef<{ x: number; y: number } | null>(null); // from finger to text

  return (
    <div
      ref={ref}
      data-text-popover
      // The knob is small, the area to touch is not.
      className={cn(
        "absolute z-10 size-11 -translate-x-1/2 cursor-grab touch-none select-none before:absolute before:left-1/2 before:size-3.5 before:-translate-x-1/2 before:rounded-full before:bg-mark",
        edge === "start" ? "-translate-y-full before:bottom-0" : "before:top-0"
      )}
      onPointerDown={(event) => {
        if (!rootRef.current) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        const line = edgeOf(rootRef.current, span, edge);
        if (!line) return;
        grabbed.current = {
          x: line.inside - event.clientX,
          y: (line.top + line.bottom) / 2 - event.clientY,
        };
        setMoving(true);
      }}
      onPointerMove={(event) => {
        const from = grabbed.current;
        if (!from || !rootRef.current) return;
        const place = wordAt(
          rootRef.current,
          event.clientX + from.x,
          event.clientY + from.y,
          edge
        );
        if (place === undefined || place === span[edge]) return;
        const changed = { ...span, [edge]: place };
        if (changed.start < changed.end) onChange(changed);
      }}
      onLostPointerCapture={() => {
        grabbed.current = null;
        setMoving(false);
      }}
    />
  );
};

// Next to a part of the article: above it, else below it, else over its end.
// Belongs into the positioned element around the text, so that it scrolls along.
export const TextPopover = ({ rootRef, span, onChange, label, children }: Props) => {
  const ref = useRef<HTMLDivElement>(null);
  const startRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const [moving, setMoving] = useState(false);

  useLayoutEffect(() => {
    const place = () => {
      const popover = ref.current;
      const parent = popover?.offsetParent?.getBoundingClientRect();
      const view = popover?.closest("[data-scroll]")?.getBoundingClientRect();
      if (!rootRef.current || !popover || !parent || !view) return;
      const rects = rectsOf(toRange(rootRef.current, span));
      const [first, last] = [rects[0], rects.at(-1)];
      if (!first || !last) return;

      const move = (element: HTMLElement | null, left: number, top: number) => {
        if (!element) return;
        element.style.left = `${left - parent.left}px`;
        element.style.top = `${top - parent.top}px`;
      };
      const start = edgeOf(rootRef.current, span, "start");
      const end = edgeOf(rootRef.current, span, "end");
      if (start) move(startRef.current, start.x, start.top);
      if (end) move(endRef.current, end.x, end.bottom);

      const { offsetWidth: width, offsetHeight: height } = popover;
      const gap = onChange ? 20 : 12; // handles need room
      let top = first.top - height - gap;
      if (top < view.top + 6) top = last.bottom + gap;
      if (top + height > view.bottom - 8) {
        top = Math.max(view.top + 6, view.bottom - 8 - height);
      }
      const left = Math.min(...rects.map((rect) => rect.left));
      const right = Math.max(...rects.map((rect) => rect.right));
      const middle = (left + right - width) / 2;
      move(popover, Math.max(parent.left, Math.min(parent.right - width, middle)), top);
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }); // on every render, since the buttons decide its size

  return (
    <>
      {onChange && (
        <>
          <Handle ref={startRef} edge="start" {...{ rootRef, span, onChange, setMoving }} />
          <Handle ref={endRef} edge="end" {...{ rootRef, span, onChange, setMoving }} />
        </>
      )}
      <div
        ref={ref}
        role="group"
        aria-label={label}
        data-text-popover
        // Or a press would end the selection.
        onMouseDown={(event) => event.preventDefault()}
        // Without a line around it; the border only shows in forced-colors mode.
        className={cn(
          "absolute z-20 w-max max-w-full rounded-lg border border-transparent bg-popover p-0.5 text-popover-foreground shadow-lg select-none dark:bg-accent",
          moving && "invisible"
        )}
      >
        {children}
      </div>
    </>
  );
};
