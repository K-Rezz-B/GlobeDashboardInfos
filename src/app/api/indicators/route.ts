import { connection } from "next/server";
import { getIndicators } from "@/lib/indicators";

/** Lu à la demande (jamais au build) ; les sources sont gardées 86400 s par le cache de données, et la réponse par le CDN. */
export async function GET() {
  await connection();
  try {
    return Response.json(await getIndicators(), { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } });
  } catch {
    return Response.json({ error: "La Banque mondiale ne répond pas pour le moment" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
