import { useSelectedLayoutSegment } from "next/navigation";
import { useState } from "react";

// The open article of a list, and the one that follows it. If the open one is
// not in the list any more, that is the one that took its place.
export const useNext = (ids: number[]) => {
  const openId = Number(useSelectedLayoutSegment());
  const index = ids.indexOf(openId);
  const [place, setPlace] = useState(0);
  if (index >= 0 && index !== place) setPlace(index);

  return { openId, nextId: index >= 0 ? ids.at(index + 1) : ids.at(place) };
};
