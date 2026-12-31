// The icon of the feed's site, or the first letter of its name. Decorative: the
// name is next to it.
export const FeedIcon = ({ name, icon }: { name: string; icon: string }) =>
  icon ? (
    // Many icons are black on nothing, so in dark mode they lie on a light
    // square. scheme-light keeps SVGs from switching to white ones.
    // eslint-disable-next-line @next/next/no-img-element -- tiny, and private to the user
    <img
      src={icon}
      alt=""
      width={16}
      height={16}
      loading="lazy"
      decoding="async"
      draggable={false}
      className="size-4 shrink-0 rounded-[3px] object-contain scheme-light dark:bg-white/90"
    />
  ) : (
    <span
      aria-hidden
      className="flex size-4 shrink-0 items-center justify-center rounded-[3px] bg-foreground/10 font-serif text-[0.6875rem] leading-none font-semibold text-foreground/80"
    >
      {name.match(/[\p{L}\p{N}]/u)?.[0].toUpperCase()}
    </span>
  );
