export const SHORTCUTS = {
  j: "Next article",
  k: "Previous article",
  m: "Mark as read or unread",
  s: "Save or remove from saved",
  h: "Highlight the selected text",
  v: "Open the original page",
  "?": "Show these shortcuts",
};

export const ShortcutKeys = () => (
  <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
    {Object.entries(SHORTCUTS).map(([key, action]) => (
      <div key={key} className="contents">
        <dt>
          <kbd className="inline-block min-w-7 rounded border bg-muted px-2 py-0.5 text-center font-mono text-xs">
            {key}
          </kbd>
        </dt>
        <dd>{action}</dd>
      </div>
    ))}
  </dl>
);
