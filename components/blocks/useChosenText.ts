import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import type { Span } from "@/lib/articleText";
import { selectedSpan } from "@/lib/textRange";

// The part of an article that the reader selected. On touch screens, `taken` says
// that the browser's own selection was ended in its favour: that closes the
// phone's menu, which a page can neither move nor see, and which would cover ours.
export type Chosen = { span: Span; taken: boolean };

const isTouch = () => matchMedia("(pointer: coarse)").matches;

export const useChosenText = (rootRef: RefObject<HTMLElement | null>) => {
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const takenAt = useRef(0);

  useEffect(() => {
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
      const selected = rootRef.current && selectedSpan(rootRef.current);
      span = selected;
      if (!selected) {
        clearTimeout(timer);
        setChosen((chosen) => (chosen?.taken ? chosen : null));
      } else if (isTouch()) {
        setChosen(null);
        // Not every phone says when the finger leaves the screen.
        later(() => {
          if (!finger) take();
        }, 700);
      } else {
        setChosen({ span: selected, taken: false });
      }
    };
    const onTouchStart = () => {
      finger = true;
    };
    const onTouchEnd = (event: TouchEvent) => {
      finger = event.touches.length > 0;
      if (event.type === "touchend" && span && isTouch()) later(take, 250);
    };

    const listening = new AbortController();
    const options = { passive: true, signal: listening.signal };
    document.addEventListener("selectionchange", onSelect, options);
    document.addEventListener("touchstart", onTouchStart, options);
    document.addEventListener("touchend", onTouchEnd, options);
    document.addEventListener("touchcancel", onTouchEnd, options);
    return () => {
      clearTimeout(timer);
      listening.abort();
    };
  }, [rootRef]);

  const clear = useCallback(() => {
    setChosen(null);
    getSelection()?.removeAllRanges();
  }, []);
  // The tap that ended the selection is not one beside it.
  const wasJustTaken = useCallback(() => Date.now() - takenAt.current < 300, []);

  return { chosen, setChosen, clear, wasJustTaken };
};
