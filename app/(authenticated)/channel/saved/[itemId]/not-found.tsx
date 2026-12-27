import Link from "next/link";

export default function NotFound() {
  return (
    <div data-article className="p-6 text-sm text-muted-foreground">
      <p className="mb-2">This article is not saved any more.</p>
      <Link href="/channel/saved" className="underline underline-offset-4">
        Back to saved articles
      </Link>
    </div>
  );
}
