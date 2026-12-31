"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Dialog } from "../ui/dialog";
import { setRead } from "./ArticleActions";
import { ShortcutKeys, SHORTCUTS } from "./ShortcutKeys";

type Key = keyof typeof SHORTCUTS;
const isKey = (key: string): key is Key => Object.hasOwn(SHORTCUTS, key);

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.matches("input, textarea, select"));

const isCovered = () =>
  document.querySelector("[role=dialog], [role=alertdialog], :popover-open");

export const Shortcuts = () => {
  const [help, setHelp] = useState(false);
  const beforeHelp = useRef<Element>(null);
  const opened = useRef(""); // the id of the row opened last, in any way
  const loading = useRef(false); // its article is not on screen yet
  const pathname = usePathname();

  // On small screens the list is hidden while an article is open.
  useEffect(() => {
    const itemId = pathname.split("/")[3]; // of /channel/<list>/<article>
    if (itemId) opened.current = `item-${itemId}`;
    const row = document.getElementById(opened.current);
    if (loading.current && !row?.getClientRects().length) {
      document.querySelector("main")?.focus();
    }
    loading.current = false;
  }, [pathname]);

  useEffect(() => {
    const open = (row: HTMLElement) => {
      opened.current = row.id;
      loading.current = !row.hasAttribute("aria-current");
      row.focus();
      row.click();
    };

    const move = (step: 1 | -1) => {
      const rows = [...document.querySelectorAll<HTMLElement>("a[id^='item-']")];
      const isOpen = (row: HTMLElement) => row.hasAttribute("aria-current");
      const focused = rows.find((row) => row === document.activeElement);
      const current = focused ?? rows.find(isOpen);
      // Reached with Tab or "Show more", but not open yet.
      const isNew = focused && focused.id !== opened.current && !isOpen(focused);

      const next =
        step === 1 && isNew
          ? focused
          : rows[(current ? rows.indexOf(current) : -1) + step];
      if (next) open(next);
      // Loads more articles and moves the focus to the first of them.
      else if (step === 1) document.getElementById("show-more")?.click();
    };

    // The row with the focus, unless its article is the one on screen.
    const otherRow = () => {
      const row = document.activeElement?.closest<HTMLElement>("a[id^='item-']");
      return row?.hasAttribute("aria-current") ? undefined : row;
    };

    // Some buttons are both in the list and below the article, one of them hidden.
    const press = (selector: string, focus = false) => {
      if (otherRow()) return;
      const element = [...document.querySelectorAll<HTMLElement>(selector)].find(
        (element) => element.getClientRects().length
      );
      if (focus) element?.focus({ preventScroll: true });
      element?.click();
    };

    const toggleRead = () => {
      const row = otherRow();
      if (!row) {
        press("[data-action=mark-unread]");
        return;
      }
      if (location.pathname.startsWith("/channel/saved")) return; // no unread marks
      setRead(Number(row.id.slice("item-".length)), !("read" in row.dataset));
    };

    const actions: Record<Key, () => void> = {
      j: () => move(1),
      k: () => move(-1),
      m: toggleRead,
      // With focus, since the row may leave the list of saved articles.
      s: () => press("[data-action=save]", true),
      h: () => press("[data-action=highlight]"),
      v: () => press("#open-original"),
      "?": () => {
        beforeHelp.current = document.activeElement;
        setHelp(true);
      },
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        isTyping(event.target) ||
        isCovered()
      ) {
        return;
      }
      // With Caps Lock on, letters arrive as capitals.
      const key = event.shiftKey ? event.key : event.key.toLowerCase();
      if (!isKey(key)) return;
      // Until the new article is there, the buttons belong to the last one.
      const isEarly = event.repeat || (loading.current && key !== "?");
      if (isEarly && key !== "j" && key !== "k") return;
      actions[key]();
      event.preventDefault();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <Dialog
      open={help}
      onOpenChange={setHelp}
      title="Keyboard shortcuts"
      description="You can turn them off on the account page."
      finalFocus={() =>
        beforeHelp.current instanceof HTMLElement ? beforeHelp.current : null
      }
    >
      <ShortcutKeys />
    </Dialog>
  );
};
