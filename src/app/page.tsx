import { App } from "@/components/App";
import { getNews } from "@/lib/news";

/** Page régénérée au plus toutes les 10 minutes. */
export const revalidate = 600;
export const maxDuration = 60;

export default async function Page() {
  // Aucun flux au moment du rendu : la page s'affiche quand même et le navigateur relit /api/news.
  const news = await getNews().catch(() => null);
  return <App initial={news} />;
}
