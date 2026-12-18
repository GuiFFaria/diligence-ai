import { proxy } from "@/lib/api/proxy";

const FILTERS = ["document", "review_status"] as const;

/** Forwards only the filters the backend knows. */
export function GET(request: Request) {
  const incoming = new URL(request.url).searchParams;
  const outgoing = new URLSearchParams();
  for (const key of FILTERS) {
    const value = incoming.get(key);
    if (value) outgoing.set(key, value);
  }
  const query = outgoing.toString();
  return proxy("/extractions", { search: query ? `?${query}` : "" });
}
