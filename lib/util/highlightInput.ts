// Of a passage and of a note
export const MAX_LENGTH = 10_000;

// Postgres refuses NUL characters and halves of characters. Server Actions get
// whatever a browser sends, so it may not even be text.
export const cleanText = (text: unknown) =>
  typeof text === "string" ? text.toWellFormed().replaceAll("\0", "").trim() : "";

// Whether Postgres can store it as an integer
export const isId = (value: unknown): value is number =>
  Number.isInteger(value) && Number(value) >= 0 && Number(value) < 2 ** 31;
