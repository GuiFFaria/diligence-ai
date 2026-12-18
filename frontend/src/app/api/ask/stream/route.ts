import { proxyStream } from "@/lib/api/proxy";

/** Backend limits are 3 to 1000 characters; leave room for JSON escaping and `k`. */
const MAX_BODY_BYTES = 16 * 1024;

/**
 * Same-origin proxy to `POST /ask/stream` (Server-Sent Events). The upstream body is passed through
 * untouched so tokens are not buffered; see `proxyStream`.
 */
export async function POST(request: Request) {
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > MAX_BODY_BYTES) {
    return Response.json({ detail: "Request body too large" }, { status: 413 });
  }
  let text: string;
  try {
    text = await request.text();
  } catch {
    return Response.json({ detail: "Request body must be JSON" }, { status: 422 });
  }
  if (text.length > MAX_BODY_BYTES) {
    return Response.json({ detail: "Request body too large" }, { status: 413 });
  }
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return Response.json({ detail: "Request body must be JSON" }, { status: 422 });
  }
  if (typeof payload !== "object" || payload === null || typeof (payload as { question?: unknown }).question !== "string") {
    return Response.json({ detail: "A question is required" }, { status: 422 });
  }
  const { question, k } = payload as { question: string; k?: unknown };
  // Forward only the fields the backend knows.
  const body = JSON.stringify(typeof k === "number" ? { question, k } : { question });
  return proxyStream("/ask/stream", { body, signal: request.signal });
}
