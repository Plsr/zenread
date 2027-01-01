import type { Metadata } from "next";
import { letIn, removeFromWaitlist } from "@/actions";
import { ConfirmButton } from "@/components/blocks/ConfirmButton";
import { SubPage } from "@/components/blocks/SubPage";
import { getWaitlist } from "@/server/waitlist";

export const metadata: Metadata = { title: "Back office" };

export default async function AdminPage() {
  const { total, entries } = await getWaitlist();

  return (
    <SubPage title="Back office">
      <section className="space-y-2">
        <h2
          // The focus moves here once an entry is gone.
          id="waitlist"
          tabIndex={-1}
          className="font-semibold outline-offset-4"
        >
          Waitlist
        </h2>
        <p className="text-sm text-muted-foreground">
          {total === 0
            ? "Nobody is waiting."
            : total > entries.length
              ? `${total} people are waiting. These are the first ${entries.length}.`
              : "These people asked for an account, the longest waiting first."}
        </p>
        <ul className="divide-y">
          {entries.map(({ id, email, date }) => (
            <li key={id} className="flex flex-wrap items-center gap-2 py-3">
              <div className="min-w-48 flex-1 text-sm wrap-anywhere">
                <bdi className="font-medium">{email}</bdi>
                {date && (
                  <p className="text-muted-foreground">
                    Since <time dateTime={date.iso}>{date.label}</time>
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <ConfirmButton
                  label="Let in"
                  name={email}
                  title="Let this person in?"
                  description={`${email} can then sign in, and gets an email that says so.`}
                  pendingLabel="Letting in…"
                  action={letIn.bind(null, id)}
                  focusAfter="waitlist"
                />
                <ConfirmButton
                  label="Remove"
                  name={email}
                  title="Remove from the waitlist?"
                  description={`${email} gets no access and no email.`}
                  pendingLabel="Removing…"
                  action={removeFromWaitlist.bind(null, id)}
                  focusAfter="waitlist"
                />
              </div>
            </li>
          ))}
        </ul>
      </section>
    </SubPage>
  );
}
