// The feed list is a popover on small screens. An open one would cover dialogs.
export const closeFeeds = () => document.getElementById("feeds")?.hidePopover();

// Where the focus goes after a dialog, or when its element disappears: the first
// of these that is on screen. The feed list may be a closed popover.
export const firstVisible = (...targets: (string | HTMLElement | null)[]) => {
  const elements = targets.map((target) =>
    typeof target === "string" ? document.getElementById(target) : target
  );
  return elements.find((element) => element?.getClientRects().length) ?? null;
};
