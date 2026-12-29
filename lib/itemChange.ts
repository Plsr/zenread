// A change to an article that its row in the list should show at once. The
// server only sends the first page again, so rows after it depend on this.
export type Change = { read?: boolean; saved?: boolean };

const EVENT = "zenread:item-change";

export const report = (id: number, change: Change) =>
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { id, change } }));

// Returns how to stop listening.
export const onReport = (listener: (id: number, change: Change) => void) => {
  const update = (event: Event) => {
    const { id, change } = (event as CustomEvent<{ id: number; change: Change }>).detail;
    listener(id, change);
  };
  window.addEventListener(EVENT, update);
  return () => window.removeEventListener(EVENT, update);
};
