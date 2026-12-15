import { getNews } from "@/lib/news";

export const revalidate = 600;
export const maxDuration = 60;

export async function GET() {
  try {
    return Response.json(await getNews());
  } catch {
    return Response.json(
      { error: "Les médias ne répondent pas pour le moment. Réessayez dans une minute." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
