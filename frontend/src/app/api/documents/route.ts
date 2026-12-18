import { proxy, proxyUpload } from "@/lib/api/proxy";

export function GET(request: Request) {
  return proxy("/documents", { signal: request.signal });
}

/** Upload: the multipart body is streamed through to the backend, never buffered. */
export function POST(request: Request) {
  return proxyUpload(request, "/documents");
}
