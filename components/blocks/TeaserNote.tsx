import type { ArticleDetails } from "@/lib/types";

type Props = { teaser: NonNullable<ArticleDetails["teaser"]>; link: string };

const NOTES = {
  cut: "This is only a teaser.",
  short: "This may be only a teaser.",
  empty: "This feed sent no text.",
};

export const TeaserNote = ({ teaser, link }: Props) => (
  <p className="mt-8 rounded-md border px-4 py-3 text-sm text-muted-foreground">
    {NOTES[teaser.kind]}{" "}
    <a
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      className="text-foreground underline underline-offset-4"
    >
      Read the full article on <bdi>{teaser.site}</bdi>
    </a>
  </p>
);
