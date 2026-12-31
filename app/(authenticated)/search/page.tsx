import type { Metadata } from "next";
import Link from "next/link";
import { ArticleMeta } from "@/components/blocks/ArticleMeta";
import { SubPage } from "@/components/blocks/SubPage";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { UserError } from "@/lib/errors";
import type { SearchResult } from "@/lib/types";
import { requireUser } from "@/server/auth";
import { MAX_RESULTS, searchItems } from "@/server/search";

export const metadata: Metadata = { title: "Search" };

const ResultLink = ({ result }: { result: SearchResult }) => (
  <Link
    href={`/channel/${result.listId}/${result.id}`}
    className="-mx-3 block rounded-md px-3 py-4 wrap-anywhere hover:bg-accent/60"
  >
    <h2 dir="auto" className="mb-1 font-serif font-medium leading-snug">
      {result.title}
    </h2>
    <ArticleMeta feedName={result.feedName} date={result.date} />
    {result.excerpt.length > 0 && (
      <p dir="auto" className="mt-1.5 text-sm text-muted-foreground">
        {result.excerpt.map(({ text, isMatch }, i) =>
          isMatch ? (
            <mark key={i} className="bg-transparent font-semibold text-foreground">
              {text}
            </mark>
          ) : (
            text
          )
        )}
      </p>
    )}
  </Link>
);

const Results = async ({ userId, query }: { userId: string; query: string }) => {
  const results = await searchItems(userId, query).catch((error: unknown) => {
    if (error instanceof UserError) return error.message;
    throw error;
  });
  if (typeof results === "string") return <FormError>{results}</FormError>;

  const { length } = results;
  const found = `${length} ${length === 1 ? "article" : "articles"} found`;
  const newest = `The newest ${length} matches. Add a word to narrow them down.`;
  return (
    <>
      <p className="text-sm text-muted-foreground">
        {length === 0 ? "No articles found." : length < MAX_RESULTS ? found : newest}
      </p>
      <ul className="divide-y">
        {results.map((result) => (
          <li key={result.id}>
            <ResultLink result={result} />
          </li>
        ))}
      </ul>
    </>
  );
};

type Props = { searchParams: Promise<{ q?: string | string[] }> };

export default async function SearchPage({ searchParams }: Props) {
  const { id } = await requireUser();
  const query = [(await searchParams).q ?? ""].flat().join(" ").trim();

  return (
    <SubPage title="Search" className="max-w-2xl gap-6">
      <form role="search" className="flex gap-2">
        <Input
          type="search"
          name="q"
          aria-label="Search your articles"
          placeholder="Words in the title or text"
          maxLength={200}
          defaultValue={query}
          autoFocus={!query}
          required
        />
        <Button>Search</Button>
      </form>
      {query && <Results userId={id} query={query} />}
    </SubPage>
  );
}
