/**
 * Shared helpers for the same-origin proxy route handlers (used when
 * NEXT_PUBLIC_API_MODE=live). The backend URL comes from API_URL.
 * Status and body pass straight through so 404 / 409 / 413 / 415 / 422 reach the client intact.
 */
export const API_URL = (process.env.API_URL ?? "http://localhost:8010").replace(/\/$/, "");

const JSON_TIMEOUT_MS = 120_000;
/** A large upload over a slow link; the backend also has to spool and sniff the file. */
const UPLOAD_TIMEOUT_MS = 5 * 60_000;
/** Whole-stream ceiling for answers. They take up to ~45 s, so this leaves generous headroom. */
const STREAM_TIMEOUT_MS = 5 * 60_000;
/** Refuse absurd uploads here instead of relaying them; the backend's own limit (30 MB default) still decides. */
const UPLOAD_HARD_CAP_BYTES = 256 * 1024 * 1024;

const unavailable = (detail = "Backend unavailable") => Response.json({ detail }, { status: 502 });

/** Combines the caller's abort (client went away) with a time limit. */
function withTimeout(ms: number, client?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(ms);
  return client ? AbortSignal.any([client, timeout]) : timeout;
}

export async function proxy(
  path: string,
  init: {
    method?: "GET" | "POST" | "DELETE";
    body?: string;
    search?: string;
    /** The incoming request's signal, so a client that left aborts the upstream call. */
    signal?: AbortSignal;
  } = {},
): Promise<Response> {
  try {
    const upstream = await fetch(`${API_URL}${path}${init.search ?? ""}`, {
      method: init.method ?? "GET",
      headers: init.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: init.body,
      signal: withTimeout(JSON_TIMEOUT_MS, init.signal),
      cache: "no-store",
    });
    return new Response(upstream.status === 204 ? null : upstream.body, {
      status: upstream.status,
      headers: {
        "Content-Type": upstream.headers.get("Content-Type") ?? "application/json",
      },
    });
  } catch {
    return unavailable();
  }
}

/**
 * Forwards a multipart upload. The request body is streamed to the backend, never buffered here,
 * so memory stays flat for large files. The multipart boundary travels in the Content-Type header.
 */
export async function proxyUpload(request: Request, path: string): Promise<Response> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!/^multipart\/form-data\s*;/i.test(contentType) || !request.body) {
    return Response.json({ detail: "Expected a multipart form with a file field" }, { status: 422 });
  }
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > UPLOAD_HARD_CAP_BYTES) {
    return Response.json({ detail: "File too large" }, { status: 413 });
  }
  try {
    const headers: Record<string, string> = { "Content-Type": contentType };
    if (Number.isFinite(length) && length > 0) headers["Content-Length"] = String(length);
    const upstream = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers,
      body: request.body,
      // Required by Node's fetch to send a stream as the body.
      duplex: "half",
      signal: withTimeout(UPLOAD_TIMEOUT_MS, request.signal),
      cache: "no-store",
    } as RequestInit & { duplex: "half" });
    return new Response(upstream.body, {
      status: upstream.status,
      headers: { "Content-Type": upstream.headers.get("Content-Type") ?? "application/json" },
    });
  } catch {
    return unavailable();
  }
}

/**
 * Relays a Server-Sent Events response untouched: the body is never read here, so tokens reach the
 * browser as they are written. Aborting the client request aborts the upstream request, which makes
 * the backend stop generating.
 */
export async function proxyStream(
  path: string,
  init: { body: string; signal?: AbortSignal },
): Promise<Response> {
  try {
    const upstream = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: init.body,
      signal: withTimeout(STREAM_TIMEOUT_MS, init.signal),
      cache: "no-store",
    });
    const type = upstream.headers.get("Content-Type") ?? "";
    if (!upstream.ok || !type.startsWith("text/event-stream")) {
      // Validation errors (422) and the like arrive as a normal HTTP error before any event.
      return new Response(upstream.body, {
        status: upstream.status,
        headers: { "Content-Type": type || "application/json" },
      });
    }
    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  } catch {
    return unavailable("LLM backend unavailable");
  }
}

/** Route ids are interpolated into a backend path, so accept digits only. */
export function parseId(raw: string): number | null {
  return /^\d{1,9}$/.test(raw) ? Number(raw) : null;
}
