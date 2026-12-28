import type { Metadata, Viewport } from "next";
import { Inter, Literata } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], style: ["normal", "italic"] });
// For what is read; Inter is for the controls around it.
const literata = Literata({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  variable: "--font-literata",
});

export const metadata: Metadata = {
  title: { default: "zenread", template: "%s · zenread" },
  description: "A quiet RSS reader",
};

// The theme colours match --background in globals.css.
export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f9f7f1" },
    { media: "(prefers-color-scheme: dark)", color: "#23211f" },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={literata.variable}>
      <body className={`${inter.className} antialiased`}>{children}</body>
    </html>
  );
}
