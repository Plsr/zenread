import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import type { Span } from "@/lib/articleText";
import { selectedSpan } from "@/lib/textRange";

// The part of an article that the reader selected. On touch screens, `taken` says
// that the browser's own selection was ended in its favour: that closes the
// phone's menu, which a page can neither move nor see, and which would cover ours.
export type Chosen = { span: Span; taken: boolean };

const isTouch = () => matchMedia("(pointer: coarse)").matches;

export const useChosenText = (rootRef: RefObject<HTMLElement | null>, enabled: boolean) => {
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const takenAt = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    let span: Span | null = null; // selected, but not taken yet
    let finger = false;
    let timer: number | undefined;
    const later = (run: () => void, delay: number) => {
      clearTimeout(timer);
      timer = window.setTimeout(run, delay);
    };

    const take = () => {
      if (!span) return;
      setChosen({ span, taken: true });
      span = null; // first, since the next line reports a change
      takenAt.current = Date.now();
      getSelection()?.removeAllRanges();
    };

    const onSelect = () => {
      const root = rootRef.current;
      const selected = root && selectedSpan(root);
      if (selected) {
        span = selected;
        if (!isTouch()) {
          setChosen({ span, taken: false });
          return;
        }
        setChosen(null);
        // Not every phone says when the finger leaves the screen.
        later(() => !finger && take(), 700);
      } else {
        clearTimeout(timer);
        span = null;
        setChosen((chosen) => (chosen?.taken ? chosen : null));
      }
    };
    const onTouchStart = () => {
      finger = true;
    };
    const onTouchEnd = (event: TouchEvent) => {
      finger = event.touches.length > 0;
      if (event.type === "touchend" && span && isTouch()) later(take, 250);
    };

    document.addEventListener("selectionchange", onSelect);
    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchend", onTouchEnd, { passive: true });
    document.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", onSelect);
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchend", onTouchEnd);
      document.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [rootRef, enabled]);

  const clear = useCallback(() => {
    setChosen(null);
    getSelection()?.removeAllRanges();
  }, []);
  // The tap that ended the selection is not one beside it.
  const wasJustTaken = useCallback(() => Date.now() - takenAt.current < 300, []);

  return { chosen, setChosen, clear, wasJustTaken };
};
