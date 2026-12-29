import { ArticleBar } from "@/components/blocks/ArticleBar";

export default function Loading() {
  return (
    <div data-article className="flex h-full flex-col">
      <p role="status" className="flex-1 p-6 text-sm text-muted-foreground">
        Loading article…
      </p>
      <ArticleBar />
    </div>
  );
}
