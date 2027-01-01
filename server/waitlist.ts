import "server-only";
import { headers } from "next/headers";
import { parseEmail } from "@/lib/email";
import { welcomeEmail } from "@/lib/emails";
import { UserError } from "@/lib/errors";
import { displayDate } from "@/lib/feeds/display";
import { visitorFrom } from "@/lib/visitor";
import { adminOnly } from "./auth";
import { claim, HOUR, sql, transaction } from "./db";
import { sendEmail } from "./email";

// For visitors without an account, so nobody has to be signed in. The answer is the
// same for an address that is already listed, so that nobody can find out who is.
export const joinWaitlist = async (email: string) => {
  const address = parseEmail(email);
  const visitor = visitorFrom((await headers()).get("x-forwarded-for"));
  if (!(await claim(`waitlist:${visitor}`, 10, HOUR))) {
    throw new UserError("Too many requests. Try again in an hour");
  }
  // Someone who was let in is not waiting any more.
  await sql`
    INSERT INTO waitlist (email) SELECT ${address}
    WHERE NOT EXISTS (SELECT 1 FROM allowed_emails WHERE email = ${address})
    ON CONFLICT DO NOTHING`;
  return address;
};

// The longest waiting. Strangers fill this list, so a page must not show all of it.
export const getWaitlist = adminOnly(async () => {
  const rows = await sql<{ id: number; email: string; created_at: Date; total: number }>`
    SELECT id, email, created_at, count(*) OVER ()::int AS total
    FROM waitlist ORDER BY id LIMIT 100`;
  return {
    total: rows[0]?.total ?? 0,
    entries: rows.map(({ id, email, created_at }) => ({ id, email, date: displayDate(created_at) })),
  };
});

// The mail is sent before the commit: if that fails, the entry stays and nobody has
// access. A second click waits for the row, finds it gone and sends nothing.
export const letIn = adminOnly((id: number) =>
  transaction(async (sql) => {
    const [entry] = await sql<{ email: string }>`
      DELETE FROM waitlist WHERE id = ${id} RETURNING email`;
    if (!entry) return;
    await sql`INSERT INTO allowed_emails (email) VALUES (${entry.email}) ON CONFLICT DO NOTHING`;
    await sendEmail(entry.email, welcomeEmail(`${process.env.BETTER_AUTH_URL}/login`));
  })
);

export const removeFromWaitlist = adminOnly(async (id: number) => {
  await sql`DELETE FROM waitlist WHERE id = ${id}`;
});
