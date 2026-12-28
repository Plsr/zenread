import type { MutedError } from "@/lib/types";

// Lists show these, and the actions that load or change what is in a list.
export const mutedErrors: Record<MutedError, string> = {
  "lists-loading": "Several of your lists are loading at once. Try again in a moment.",
  "too-many-lists": "Many people are loading their lists. Try again in a moment.",
  "mutes-too-slow":
    "Looking for your muted words took too long. Try again, or remove some of them in your account.",
};
