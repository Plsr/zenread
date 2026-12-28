import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArticleDate } from "@/components/blocks/feed";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getSearchPage } from "@/data/services/pages/searchPage.service";
import type { SearchResult } from "@/lib/types";

export const metadata: Metadata = { title: "Search" };

const Excerpt = ({ parts }: { parts: SearchResult["excerpt"] }) => (
  <p dir="auto" className="mt-1.5 text-sm text-muted-foreground">
    {parts.map(({ text, isMatch }, i) =>
      isMatch ? (
        <mark key={i} className="bg-transparent font-semibold text-foreground">
          {text}
        </mark>
      ) : (
        text
      )
    )}
  </p>
);

const messages = {
  "still-searching": "Your last search is still running. Try again in a moment",
  "too-many-searches": "Too many people are searching. Try again in a moment",
  "search-too-slow": "This search took too long. Try more specific words",
};

const SearchPage = async ({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) => {
  const { q } = await searchParams;
  const query = (Array.isArray(q) ? q[0] : (q ?? "")).trim();
  const { data, error } = await getSearchPage(query);

  if (error === "unauthenticated") {
    redirect("/login");
  }

  const results = data?.results ?? [];

  return (
    <main className="mx-auto w-full max-w-2xl space-y-6 p-6 lg:py-12">
      <Link
        href="/channel"
        className="inline-block text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
      >
        Back to feeds
      </Link>
      <h1 className="font-serif text-3xl font-semibold tracking-tight">Search</h1>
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
        <Button type="submit">Search</Button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {messages[error]}
        </p>
      )}
      {query && data && (
        <p className="text-sm text-muted-foreground">
          {results.length === 0
            ? "No articles found."
            : data.isFull
              ? `The newest ${results.length} matches. Add a word to narrow them down.`
              : `${results.length} ${results.length === 1 ? "article" : "articles"} found`}
        </p>
      )}
      <ul className="divide-y">
        {results.map((result) => (
          <li key={result.id}>
            <Link
              href={`/channel/${result.listId}/${result.id}`}
              className="-mx-3 block rounded-md px-3 py-4 wrap-anywhere hover:bg-accent/60"
            >
              <h2 dir="auto" className="mb-1 font-serif font-medium leading-snug">
                {result.title}
              </h2>
              <div className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                <bdi>{result.feedName}</bdi>
                <ArticleDate date={result.date} />
              </div>
              {result.excerpt.length > 0 && <Excerpt parts={result.excerpt} />}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
};

export default SearchPage;
