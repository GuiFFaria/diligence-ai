/** Defensive reading of an item's field-specific `data` object. */

export interface DataRow {
  key: string;
  label: string;
  value: string;
}

export interface ItemSummary {
  /** The main line: `title` for key risks, otherwise `summary`. */
  headline: string | null;
  rows: DataRow[];
}

/** Known keys per field, in display order. Anything else is shown after them. */
const KNOWN_KEYS: Record<string, string[]> = {
  revenue_concentration: ["customer", "percent_of_revenue"],
  change_of_control: ["trigger", "consequence"],
  covenants: ["kind", "threshold"],
  key_risks: [],
};

const LABELS: Record<string, string> = {
  percent_of_revenue: "% of revenue",
};

export function humanizeKey(key: string): string {
  if (LABELS[key]) return LABELS[key];
  const text = key.replace(/[_-]+/g, " ").trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : key;
}

function formatValue(key: string, value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "number" && Number.isFinite(value)) {
    return key === "percent_of_revenue" ? `${value}%` : String(value);
  }
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) {
    const parts = value.map((v) => formatValue(key, v)).filter((v): v is string => v !== null);
    return parts.length ? parts.join(", ") : null;
  }
  try {
    return JSON.stringify(value);
  } catch {
    return null;
  }
}

export function summarizeItem(
  field: string,
  data: Record<string, unknown> | null | undefined,
): ItemSummary {
  const safe = data && typeof data === "object" && !Array.isArray(data) ? data : {};
  const title = formatValue("title", safe.title);
  const summary = formatValue("summary", safe.summary);
  // A title leads when there is one (key risks); the summary then becomes the first row.
  const headline = title ?? summary;
  const known = KNOWN_KEYS[field] ?? [];
  const extra = Object.keys(safe).filter(
    (k) => k !== "title" && k !== "summary" && !known.includes(k),
  );
  const order = [...(title ? ["summary"] : []), ...known, ...extra];

  const rows: DataRow[] = [];
  for (const key of order) {
    const value = formatValue(key, safe[key]);
    if (value !== null) rows.push({ key, label: humanizeKey(key), value });
  }
  return { headline, rows };
}
