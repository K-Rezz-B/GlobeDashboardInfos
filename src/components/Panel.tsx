"use client";
import { X } from "@phosphor-icons/react";
import { useEffect, useRef, type ReactNode } from "react";
import { IconButton } from "@/components/ui";
import s from "./Panel.module.css";

/** Panneau de détail : à droite sur ordinateur, montant du bas au téléphone. `id` change = retour en haut. */
export function Panel({ id, label, top, children, onClose }: { id: string; label: string; top: ReactNode; children: ReactNode; onClose(): void }) {
  const ref = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement;
    ref.current?.focus({ preventScroll: true });
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    body.current?.scrollTo(0, 0);
  }, [id]);
  return (
    <>
      <div className={s.veil} onClick={onClose} aria-hidden />
      <aside ref={ref} className={s.panel} aria-label={label} tabIndex={-1}>
        <div className={s.top}>
          <div>{top}</div>
          <IconButton label="Fermer" shortcut="Échap" onClick={onClose} className={s.close}><X size={18} /></IconButton>
        </div>
        <div ref={body} className={s.scroll}>
          <div key={id} className={s.content}>{children}</div>
        </div>
      </aside>
    </>
  );
}

/** Ligne d'histoire dans un panneau (autres sujets du lieu, sujets d'un pays). */
export function PanelStory({ title, meta, color, onClick }: { title: string; meta: string; color: string; onClick(): void }) {
  return (
    <li>
      <button type="button" className={s.story} onClick={onClick}>
        <span>{title}</span>
        <small><i style={{ background: color }} />{meta}</small>
      </button>
    </li>
  );
}
