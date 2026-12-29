import Link from "next/link";

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 p-6">
      <p className="font-serif text-lg font-semibold">zenread</p>
      {children}
      <Link
        href="/privacy"
        className="self-center text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
      >
        Privacy
      </Link>
    </main>
  );
}
