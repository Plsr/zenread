import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { feedName, ItemDate, itemTitle } from "@/components/blocks/feed";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getUserId } from "@/lib/auth";
import { getChannels } from "@/lib/database";
import { LoadError } from "@/lib/fetchUrl";
import { MAX_RESULTS, searchItems } from "@/lib/search";

export const metadata: Metadata = { title: "Search" };

// The matches are enclosed in \u0001 and \u0002, so every second part is one.
const Excerpt = ({ text }: { text: string }) => (
  <p dir="auto" className="mt-1.5 text-sm text-muted-foreground">
    {text.split(/[\u0001\u0002]/).map((part, i) =>
      i % 2 ? (
        <mark key={i} className="bg-transparent font-semibold text-foreground">
          {part}
        </mark>
      ) : (
        part
      )
    )}
  </p>
);

const SearchPage = async ({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) => {
  if (!(await getUserId())) {
    redirect("/login");
  }

  const { q } = await searchParams;
  const query = (Array.isArray(q) ? q[0] : (q ?? "")).trim();
  const channels = await getChannels();
  let items: Awaited<ReturnType<typeof searchItems>> = [];
  let error = "";
  try {
    items = await searchItems(query);
  } catch (cause) {
    if (!(cause instanceof LoadError)) throw cause;
    error = cause.message;
  }

  return (
    <main className="mx-auto w-full max-w-2xl space-y-6 p-6 lg:py-12">
      <Link
        href="/channel"
        className="inline-block text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
      >
        Back to feeds
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Search</h1>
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
          {error}
        </p>
      )}
      {query && !error && (
        <p className="text-sm text-muted-foreground">
          {items.length === 0
            ? "No articles found."
            : items.length === MAX_RESULTS
              ? `The newest ${MAX_RESULTS} matches. Add a word to narrow them down.`
              : `${items.length} ${items.length === 1 ? "article" : "articles"} found`}
        </p>
      )}
      <ul className="divide-y">
        {items.map((item) => {
          const channel = channels.find(({ id }) => id === item.channel_id);
          return (
            <li key={item.id}>
              <Link
                href={`/channel/${item.channel_id}/${item.id}`}
                className="-mx-3 block rounded-md px-3 py-4 wrap-anywhere hover:bg-accent/60"
              >
                <h2 dir="auto" className="mb-1 text-sm font-medium leading-snug">
                  {itemTitle(item)}
                </h2>
                <div className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                  {channel && <bdi>{feedName(channel)}</bdi>}
                  <ItemDate item={item} />
                </div>
                {item.excerpt && <Excerpt text={item.excerpt} />}
              </Link>
            </li>
          );
        })}
      </ul>
    </main>
  );
};

export default SearchPage;
