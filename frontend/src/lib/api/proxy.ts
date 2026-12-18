/**
 * Shared helper for the same-origin proxy route handlers (used when
 * NEXT_PUBLIC_API_MODE=live). The backend URL comes from API_URL.
 * Status and body pass straight through so 404 / 409 / 422 reach the client intact.
 */
const API_URL = (process.env.API_URL ?? "http://localhost:8010").replace(/\/$/, "");
const TIMEOUT_MS = 120_000;

export async function proxy(
  path: string,
  init: { method?: "GET" | "POST"; body?: string; search?: string } = {},
): Promise<Response> {
  try {
    const upstream = await fetch(`${API_URL}${path}${init.search ?? ""}`, {
      method: init.method ?? "GET",
      headers: init.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: init.body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        "Content-Type": upstream.headers.get("Content-Type") ?? "application/json",
      },
    });
  } catch {
    return Response.json({ detail: "Backend unavailable" }, { status: 502 });
  }
}

/** Route ids are interpolated into a backend path, so accept digits only. */
export function parseId(raw: string): number | null {
  return /^\d{1,9}$/.test(raw) ? Number(raw) : null;
}
