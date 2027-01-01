import "server-only";
import { headers } from "next/headers";
import { parseEmail } from "@/lib/email";
import { UserError } from "@/lib/errors";
import { visitorFrom } from "@/lib/visitor";
import { claim, HOUR, sql } from "./db";

// For visitors without an account, so nobody has to be signed in. The answer is the
// same for an address that is already listed, so that nobody can find out who is.
export const joinWaitlist = async (email: string) => {
  const address = parseEmail(email);
  const visitor = visitorFrom((await headers()).get("x-forwarded-for"));
  if (!(await claim(`waitlist:${visitor}`, 10, HOUR))) {
    throw new UserError("Too many requests. Try again in an hour");
  }
  await sql`INSERT INTO waitlist (email) VALUES (${address}) ON CONFLICT DO NOTHING`;
  return address;
};
