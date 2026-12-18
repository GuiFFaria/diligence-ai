import { parseId, proxy } from "@/lib/api/proxy";

export async function GET(_request: Request, ctx: RouteContext<"/api/extractions/[id]">) {
  const id = parseId((await ctx.params).id);
  if (id === null) return Response.json({ detail: "Extraction not found" }, { status: 404 });
  return proxy(`/extractions/${id}`);
}
