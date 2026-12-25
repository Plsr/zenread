export class ReaderError extends Error {}

const ITEM = "tag:google.com,2005:reader/item/";

export const longId = (id: number) => ITEM + id.toString(16).padStart(16, "0");

// The long form is hexadecimal, the short one decimal.
export const parseItemId = (value: string) => {
  const isLong = value.startsWith(ITEM);
  const digits = isLong ? value.slice(ITEM.length) : value;
  if (!(isLong ? /^[0-9a-f]{1,16}$/i : /^\d{1,19}$/).test(digits)) {
    throw new ReaderError("Invalid item id");
  }
  return parseInt(digits, isLong ? 16 : 10);
};
