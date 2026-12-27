// Focuses the first of these elements that can take it. Elements disappear
// with a removed feed, or are hidden with the feed list on small screens.
export const focusFirst = (...ids: string[]) => {
  for (const id of ids) {
    const element = document.getElementById(id);
    element?.focus();
    if (element && document.activeElement === element) return;
  }
};

// The feed list is a popover on small screens. An open one would cover dialogs.
export const closeFeeds = () => document.getElementById("feeds")?.hidePopover();

// After a dialog, back to the button that opened it. That is out of sight if
// the feeds were a popover.
export const returnFocus = (event: Event, trigger: HTMLElement | null) => {
  event.preventDefault();
  trigger?.focus();
  if (document.activeElement !== trigger) focusFirst("feeds-button");
};
