import { headers } from "next/headers";
import { visitorFrom } from "@/lib/visitor";

export const HOUR = 60 * 60; // seconds
export const DAY = 24 * HOUR;

// Who to count sign-in attempts for
export const getVisitor = async () =>
  visitorFrom((await headers()).get("x-forwarded-for"));
