"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import s from "./states.module.css";

export type Mood = "veille" | "cherche" | "inquiete" | "dort";

const HEAD: Record<Mood, string | undefined> = {
  veille: undefined,
  cherche: "rotate(-6 100 62)",
  inquiete: "translate(-4 3) rotate(4 100 62)",
  dort: "translate(-3 13) rotate(26 100 62)",
};

/** La vigie : une mouette perchée en haut du mât. Décorative, le texte voisin dit tout. */
export function Gull({ mood, size = 120 }: { mood: Mood; size?: number }) {
  return (
    <svg className={s.gull} width={size} height={size} viewBox="0 0 160 160" aria-hidden focusable="false">
      <g className={s.mast}>
        <rect x="72" y="124" width="10" height="36" />
        <rect x="58" y="118" width="38" height="8" rx="3" />
      </g>
      <path className={s.leg} d="M74 106v12M85 106v12" />
      {/* Queue, corps, tête : même blanc, une seule silhouette. */}
      <path className={s.body} d="M16 99C38 90 52 64 84 55c12-4 30-3 36 9 7 22-8 46-38 47-26 1-44-6-66-12Z" />
      <g transform={HEAD[mood]}>
        <path className={s.body} d="M78 68C88 60 84 46 88 38c5-12 20-16 30-9 9 6 10 17 6 26-3 8-2 14-4 22Z" />
        {mood === "inquiete" ? (
          <>
            <path className={s.beak} d="M124 37c9-1 16 0 21 3-7 2-13 4-20 5Z" />
            <path className={s.beak} d="M125 47c6 0 11 2 15 5-6 1-11 1-16-1Z" />
            <path className={s.tuft} d="M98 29c-2-5-6-8-10-9M104 27c0-5-2-9-5-12" />
          </>
        ) : (
          <path className={s.beak} d="M124 37c9-1 17 1 21 5 1 2 0 5-2 7-2-2-9-2-18 0Z" />
        )}
        {mood === "dort" ? <path className={s.line} d="M107 39c2 3 7 3 9 0" /> : mood !== "cherche" && <circle className={s.eye} cx="112" cy="39" r={mood === "inquiete" ? 4 : 3.4} />}
        {mood === "cherche" && (
          <g>
            <path className={s.tube} d="M108 28h18v13h-18z" />
            <path className={s.tube2} d="M126 26h22v17h-22z" />
            <path className={s.lens} d="M148 24h5v21h-5z" />
          </g>
        )}
      </g>
      {/* Aile repliée, pointe sombre ; levée vers la longue-vue quand elle cherche. */}
      {mood === "cherche" ? (
        <path className={s.wing} d="M40 92c14-8 24-24 46-26 16-1 24-8 30-20 8 14 2 32-12 42-18 12-42 10-64 4Z" />
      ) : (
        <>
          <path className={s.wing} d="M14 96c24-8 36-28 64-30 18-1 26 10 18 20-14 18-52 18-82 10Z" />
          <path className={s.tip} d="M6 97c10-2 20-6 28-12 6 4 12 11 14 15-14 1-30 0-42-3Z" />
        </>
      )}
    </svg>
  );
}

export function EmptyState({ mood, title, text, action }: { mood: Mood; title: string; text: string; action?: ReactNode }) {
  return (
    <div className={s.empty}>
      <Gull mood={mood} />
      <p className={s.emptyTitle}>{title}</p>
      <p className={s.emptyText}>{text}</p>
      {action && <div className={s.actions}>{action}</div>}
    </div>
  );
}

/** Page entière d'erreur ou introuvable : même gabarit, titre de niveau 1. */
export function FullState({ mood, title, text, action, reference }: { mood: Mood; title: string; text: string; action: ReactNode; reference?: string }) {
  return (
    <main className={s.full}>
      <Gull mood={mood} size={160} />
      <h1 className={s.fullTitle}>{title}</h1>
      <p className={s.emptyText}>{text}</p>
      <div className={s.actions}>{action}</div>
      {reference && <p className={s.reference}>Référence de l&apos;erreur : <code>{reference}</code></p>}
    </main>
  );
}

function watchNetwork(notify: () => void) {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
}

export function OfflineBanner() {
  const online = useSyncExternalStore(watchNetwork, () => navigator.onLine, () => true);
  return (
    <div role="status" className={s.offlineSlot}>
      {!online && (
        <p className={s.offline}>
          <Gull mood="inquiete" size={40} />
          <span>
            <strong>Vous êtes hors ligne</strong>
            La carte et les sujets déjà chargés restent consultables. Les actualités reprendront au retour du réseau.
          </span>
        </p>
      )}
    </div>
  );
}

/** Attente de la carte : un globe au trait dont les méridiens défilent. */
export function LoadingGlobe() {
  return (
    <div className={s.loading} role="status">
      <svg viewBox="0 0 200 200" aria-hidden focusable="false">
        <circle className={s.disk} cx="100" cy="100" r="96" />
        <path className={s.grid} d="M4 100h192M17 52h166M17 148h166" />
        {[0, 1, 2, 3].map((i) => <ellipse key={i} className={s.meridian} style={{ animationDelay: `${i * -3}s` }} cx="100" cy="100" rx="96" ry="96" />)}
      </svg>
      <p>Chargement de la carte</p>
    </div>
  );
}
