"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { markRead, markUnread } from "@/actions";
import { report } from "@/lib/itemChange";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { ShortcutKeys } from "./ShortcutKeys";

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
      const focused = rows.indexOf(document.activeElement as HTMLElement);
      const current =
        focused >= 0
          ? focused
          : rows.findIndex((row) => row.getAttribute("aria-current") === "page");
      // Reached with Tab or "Show more", but not open yet.
      const isNew =
        focused >= 0 &&
        rows[focused].id !== opened.current &&
        !rows[focused].hasAttribute("aria-current");

      const next = rows[step === 1 && isNew ? focused : current + step];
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
      const itemId = Number(row.id.slice("item-".length));
      const read = !("read" in row.dataset);
      report(itemId, { read });
      void (read ? markRead(itemId) : markUnread(null, itemId)).catch(() =>
        report(itemId, { read: !read })
      );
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
      if (key === "j") move(1);
      else if (key === "k") move(-1);
      // Until the new article is there, the buttons belong to the last one.
      else if (event.repeat || (loading.current && key !== "?")) return;
      else if (key === "m") toggleRead();
      // With focus, since the row may leave the list of saved articles.
      else if (key === "s") press("[data-action=save]", true);
      else if (key === "h") press("[data-action=highlight]");
      else if (key === "v") press("#open-original");
      else if (key === "?") {
        beforeHelp.current = document.activeElement;
        setHelp(true);
      } else return;
      event.preventDefault();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <Dialog open={help} onOpenChange={setHelp}>
      <DialogContent
        finalFocus={() => beforeHelp.current as HTMLElement | null}
      >
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>
            You can turn them off on the account page.
          </DialogDescription>
        </DialogHeader>
        <ShortcutKeys />
      </DialogContent>
    </Dialog>
  );
};
