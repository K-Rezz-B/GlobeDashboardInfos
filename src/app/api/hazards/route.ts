import { connection } from "next/server";
import { getHazards } from "@/lib/hazards";

/** Lu à la demande (jamais au build) ; les sources sont gardées 900 s par le cache de données, et la réponse par le CDN. */
export async function GET() {
  await connection();
  try {
    return Response.json(await getHazards(), { headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600" } });
  } catch {
    return Response.json({ error: "Les services de l'USGS et de la NASA ne répondent pas pour le moment" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
