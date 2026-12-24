import Link from "next/link";

export default function NotFound() {
  return (
    <div data-article className="p-6 text-sm text-muted-foreground">
      <p className="mb-2">This article is no longer in the feed.</p>
      <Link href="/channel" className="underline underline-offset-4">
        Back to feeds
      </Link>
    </div>
  );
}
