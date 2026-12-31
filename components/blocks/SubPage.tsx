import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// A page outside of the reader, with a way back
export const SubPage = ({
  title,
  intro,
  className,
  children,
}: {
  title: string;
  intro?: ReactNode;
  className?: string;
  children: ReactNode;
}) => (
  <main
    className={cn("mx-auto flex min-h-dvh w-full max-w-md flex-col gap-8 p-6 py-12", className)}
  >
    <div className="space-y-4">
      <Link
        href="/channel"
        className="inline-block text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
      >
        Back to feeds
      </Link>
      <h1 className="font-serif text-3xl font-semibold tracking-tight">{title}</h1>
      {intro && <p className="text-sm text-muted-foreground">{intro}</p>}
    </div>
    {children}
  </main>
);
