import { parseId, proxy } from "@/lib/api/proxy";

export async function POST(request: Request, ctx: RouteContext<"/api/extractions/[id]/review">) {
  const id = parseId((await ctx.params).id);
  if (id === null) return Response.json({ detail: "Extraction not found" }, { status: 404 });
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ detail: "Request body must be JSON" }, { status: 422 });
  }
  return proxy(`/extractions/${id}/review`, { method: "POST", body: JSON.stringify(payload) });
}
