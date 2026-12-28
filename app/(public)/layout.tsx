export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 p-6">
      <p className="font-serif text-lg font-semibold">zenread</p>
      {children}
    </main>
  );
}
