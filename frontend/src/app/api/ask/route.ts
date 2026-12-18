/**
 * Same-origin proxy to the backend `POST /ask`, so the browser needs no CORS.
 * Used when NEXT_PUBLIC_API_MODE=live. Backend URL comes from API_URL.
 */
const API_URL = process.env.API_URL ?? "http://localhost:8010";
const TIMEOUT_MS = 120_000;

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ detail: "Request body must be JSON" }, { status: 422 });
  }

  try {
    const upstream = await fetch(`${API_URL.replace(/\/$/, "")}/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    // Pass status and body straight through so 422 / 502 reach the client intact.
    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        "Content-Type": upstream.headers.get("Content-Type") ?? "application/json",
      },
    });
  } catch {
    return Response.json({ detail: "LLM backend unavailable" }, { status: 502 });
  }
}
