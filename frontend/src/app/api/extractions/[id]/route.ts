import { parseId, proxy } from "@/lib/api/proxy";

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = parseId((await ctx.params).id);
  if (id === null) return Response.json({ detail: "Extraction not found" }, { status: 404 });
  return proxy(`/extractions/${id}`);
}
