const formatter = new Intl.DateTimeFormat(undefined, {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** Short local date and time; falls back to the raw text for anything unparseable. */
export function formatWhen(iso: string | null | undefined): string {
  if (!iso) return "unknown date";
  const time = Date.parse(iso);
  return Number.isNaN(time) ? iso : formatter.format(time);
}
