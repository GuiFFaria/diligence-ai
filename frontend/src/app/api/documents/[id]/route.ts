import { parseId, proxy } from "@/lib/api/proxy";

type Ctx = { params: Promise<{ id: string }> };

const notFound = () => Response.json({ detail: "Document not found" }, { status: 404 });

export async function GET(request: Request, ctx: Ctx) {
  const id = parseId((await ctx.params).id);
  if (id === null) return notFound();
  return proxy(`/documents/${id}`, { signal: request.signal });
}

export async function DELETE(request: Request, ctx: Ctx) {
  const id = parseId((await ctx.params).id);
  if (id === null) return notFound();
  return proxy(`/documents/${id}`, { method: "DELETE", signal: request.signal });
}
