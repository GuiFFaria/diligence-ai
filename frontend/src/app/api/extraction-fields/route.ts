import { proxy } from "@/lib/api/proxy";

export function GET() {
  return proxy("/extraction-fields");
}
