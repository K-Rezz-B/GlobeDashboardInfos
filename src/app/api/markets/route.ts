import { connection } from "next/server";
import { getMarkets } from "@/lib/markets";

/** Lu à la demande (jamais au build) ; les sources sont gardées 120 s par le cache de données, et la réponse par le CDN. */
export async function GET() {
  await connection();
  try {
    return Response.json(await getMarkets(), { headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600" } });
  } catch {
    return Response.json({ error: "Les cours ne répondent pas pour le moment" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
