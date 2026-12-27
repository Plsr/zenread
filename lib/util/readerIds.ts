import type { MutedError } from "@/lib/types";

// What can be wrong with a request of a phone app, or stop the answer
export type ReaderErrorCode =
  | "invalid-item-id"
  | "invalid-number"
  | "too-many-items"
  | "unknown-stream"
  | "unknown-filter"
  | "request-too-large"
  | MutedError;

export class ReaderError extends Error {
  code: ReaderErrorCode;

  constructor(code: ReaderErrorCode) {
    super(code);
    this.code = code;
  }
}

const ITEM = "tag:google.com,2005:reader/item/";

export const longId = (id: number) => ITEM + id.toString(16).padStart(16, "0");

// The long form is hexadecimal, the short one decimal.
export const parseItemId = (value: string) => {
  const isLong = value.startsWith(ITEM);
  const digits = isLong ? value.slice(ITEM.length) : value;
  if (!(isLong ? /^[0-9a-f]{1,16}$/i : /^\d{1,19}$/).test(digits)) {
    throw new ReaderError("invalid-item-id");
  }
  return parseInt(digits, isLong ? 16 : 10);
};
