import { claimIcon, fetchIcon, saveIcon } from "@/data/repositories/icons.repo";

const WORKERS = 4;

const work = async () => {
  for (let feed; (feed = await claimIcon()); ) {
    try {
      const icon = await fetchIcon(feed.site_url);
      if (icon) await saveIcon(feed, icon); // else the old one stays
    } catch (error) {
      console.error("Failed to load icon", feed.id, error);
    }
  }
};

// Fetches the icons that are due, a few at a time. What becomes due while this
// runs is found now or by the next run, a minute later.
let running = false;
export const loadIcons = async () => {
  if (running) return;
  running = true;
  try {
    await Promise.all(Array.from({ length: WORKERS }, work));
  } catch (error) {
    console.error("Icon worker failed", error);
  } finally {
    running = false;
  }
};
