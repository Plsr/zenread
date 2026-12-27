export type NameError = "name-missing" | "name-too-long";

// What is wrong with the name of a feed or folder, if anything
export const checkName = (name: string): NameError | undefined =>
  !name ? "name-missing" : name.length > 200 ? "name-too-long" : undefined;
