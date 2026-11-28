/** @deprecated Use /api/care. Kept so older clients and bookmarks keep working. */
import { GET as careGET } from "../care/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return careGET(request);
}
