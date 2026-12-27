const codeOf = (error: unknown) => String((error as { code?: string }).code);

// Raised by the database when the account has its maximum of feeds.
export const isAccountFull = (error: unknown) => codeOf(error) === "ZR001";

export const isDeadlock = (error: unknown) => codeOf(error) === "40P01";

export const isDuplicate = (error: unknown) => codeOf(error) === "23505";

// "Data exception": the values cannot be stored.
export const isInvalidData = (error: unknown) => codeOf(error).startsWith("22");

// "Query canceled": it reached the time limit.
export const isTimeout = (error: unknown) => codeOf(error) === "57014";
