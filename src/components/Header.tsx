import { ArrowsClockwise, GlobeHemisphereWest, SquaresFour, VideoCamera } from "@phosphor-icons/react";
import { Logo } from "@/components/Logo";
import { Button, IconButton, Segmented } from "@/components/ui";
import { formatTime } from "@/lib/format";
import type { NewsPayload } from "@/lib/types";
import s from "./Header.module.css";

export type ViewName = "carte" | "tableau";

interface Props { view: ViewName; news: NewsPayload | null; loading: boolean; failed: boolean; onView(v: ViewName): void; onRefresh(): void; onVideo(): void }

export function Header({ view, news, loading, failed, onView, onRefresh, onVideo }: Props) {
  const icon = (v: ViewName, Icon: typeof SquaresFour) => <Icon size={16} weight={view === v ? "fill" : "regular"} />;
  return (
    <header className={s.header}>
      <h1 className={s.logo}><Logo /></h1>
      <Segmented
        label="Affichage"
        value={view}
        onChange={onView}
        options={[{ value: "carte", label: "Carte", icon: icon("carte", GlobeHemisphereWest) }, { value: "tableau", label: "Tableau", icon: icon("tableau", SquaresFour) }]}
      />
      <div className={s.status}>
        {news && (
          <p className={s.fresh} title={news.failed.length ? `Sans réponse : ${news.failed.join(", ")}` : undefined}>
            {failed ? "Relecture impossible, données de " : "Mis à jour à "}
            <span className={s.figure}>{formatTime(news.at)}</span>
            <span className={s.media}> · {news.mediaOk === news.mediaTotal ? `${news.mediaTotal} médias` : `${news.mediaOk} médias sur ${news.mediaTotal}`}</span>
          </p>
        )}
        <IconButton label={loading ? "Lecture des flux…" : "Actualiser"} onClick={onRefresh} disabled={loading} className={s.refresh}>
          <ArrowsClockwise size={18} className={loading ? s.turning : undefined} />
        </IconButton>
        <Button variant="primary" onClick={onVideo} disabled={!news} icon={<VideoCamera size={18} />} aria-keyshortcuts="V" className={s.video}>
          <span>Mode vidéo</span>
        </Button>
      </div>
    </header>
  );
}
