// The text stored per feed, without what someone saved: otherwise one reader
// could fill up a feed for all others.
export const MAX_FEED_BYTES = 5 * 1024 * 1024;

// Which articles to store, given their sizes and those of their stored
// versions, in the feed's order. What does not grow always fits.
export const fitting = (sizes: number[], stored: number[], room: number) => {
  let total = 0;
  return sizes.map((size, i) => {
    const fits = size <= (stored[i] ?? -1) || total + size <= room;
    if (fits) total += size;
    return fits;
  });
};
