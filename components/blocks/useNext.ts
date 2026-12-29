import { useSelectedLayoutSegment } from "next/navigation";
import { useState } from "react";

// The open article of a list, and the one that follows it. If the open one is
// not in the list any more, that is the one that took its place. If it never
// was, its place is unknown, and only `start` can say where to go on.
export const useNext = (ids: number[], start?: number) => {
  const openId = Number(useSelectedLayoutSegment()); // 0 if there is none
  const index = ids.indexOf(openId);
  const [seen, setSeen] = useState({ id: 0, index: 0 }); // the last one in the list
  if (index >= 0 && (seen.id !== openId || seen.index !== index)) {
    setSeen({ id: openId, index });
  }

  const next = index >= 0 ? index + 1 : seen.id === openId ? seen.index : start;
  return {
    openId,
    nextId: next === undefined ? undefined : ids[next],
    atEnd: next !== undefined && next >= ids.length,
  };
};
