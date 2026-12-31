"use client";

import { useState } from "react";
import { importOpml } from "@/actions";
import type { ImportResult, Result } from "@/lib/types";
import { ActionForm } from "../ui/form";
import { Field, Input } from "../ui/input";

const MAX_LISTED = 20;

const count = (feeds: number) => `${feeds} ${feeds === 1 ? "feed" : "feeds"}`;

const send = async (formData: FormData): Promise<Result<ImportResult>> => {
  // Next refuses larger requests before the action can say why.
  const file = formData.get("file");
  return file instanceof File && file.size > 1_000_000
    ? { ok: false, error: "This file is too large. The limit is 1 MB" }
    : importOpml(formData);
};

const Imported = ({ added, skipped, full, invalid }: ImportResult) => (
  <>
    <p className="font-medium">
      {count(added)} added{added > 0 && ". Their articles arrive over the next minutes"}
    </p>
    {skipped > 0 && <p>{count(skipped)} skipped, already in your list</p>}
    {full > 0 && <p>{count(full)} not added, over the limit</p>}
    {invalid.length > 0 && (
      <>
        <p>{count(invalid.length)} not added, no valid address:</p>
        <ul className="list-disc pl-5 text-muted-foreground wrap-anywhere">
          {invalid.slice(0, MAX_LISTED).map((name, index) => (
            <li key={index}>
              <bdi>{name.slice(0, 200)}</bdi>
            </li>
          ))}
          {invalid.length > MAX_LISTED && <li>and {invalid.length - MAX_LISTED} more</li>}
        </ul>
      </>
    )}
    {added + skipped + full + invalid.length === 0 && <p>The file lists no feeds.</p>}
  </>
);

export const ImportForm = () => {
  const [result, setResult] = useState<ImportResult | null>(null);

  return (
    <>
      <ActionForm
        action={(formData) => {
          setResult(null);
          return send(formData);
        }}
        onSuccess={(result, form) => {
          setResult(result);
          form.reset();
        }}
        submit="Import"
        pendingLabel="Importing…"
        button={{ className: "sm:mr-auto" }}
      >
        {(invalid) => (
          <Field id="file" label="OPML file">
            {/* No accept: phones grey out .opml files when it is set. */}
            <Input id="file" name="file" type="file" required {...invalid} />
          </Field>
        )}
      </ActionForm>
      <div role="status" className="space-y-1 text-sm">
        {result && <Imported {...result} />}
      </div>
    </>
  );
};
