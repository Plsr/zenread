// Items are shared by all users: every query must go through a subscription or
// the user's own item_states. This one is for single items, with the user's id
// as $1: allowed are those of a followed feed and those the user saved.
export const ACCESSIBLE = `
  items JOIN feeds ON feeds.id = items.feed_id
    LEFT JOIN channels ON channels.feed_id = feeds.id AND channels.user_id = $1
    LEFT JOIN item_states ON item_id = items.id AND item_states.user_id = $1
  WHERE (channels.id IS NOT NULL OR saved_at IS NOT NULL)`;
