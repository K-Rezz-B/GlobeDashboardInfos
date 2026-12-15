"use client";
import { Check, Crosshair, GlobeHemisphereWest, MapTrifold, Minus, Plus, Stack } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { IconButton, Segmented } from "@/components/ui";
import type { MapStyle, Projection } from "@/globe/contract";
import { LAYERS, type LayerId } from "@/lib/layers";
import s from "./Map.module.css";

const STYLES: { value: MapStyle; label: string }[] = [{ value: "nuit", label: "Nuit" }, { value: "satellite", label: "Satellite" }, { value: "atlas", label: "Atlas" }];

interface Props {
  projection: Projection; mapStyle: MapStyle; layer: LayerId; hazards: boolean; hazardsBusy: boolean;
  onProjection(p: Projection): void; onStyle(v: MapStyle): void; onLayer(v: LayerId): void; onHazards(on: boolean): void;
  onZoom(factor: number): void; onHome(): void;
}

export function MapControls(p: Props) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("keydown", key, true);
    };
  }, [open]);
  const current = LAYERS.find((l) => l.id === p.layer);
  return (
    <>
      <div className={s.bar}>
        <Segmented
          label="Projection"
          value={p.projection}
          onChange={p.onProjection}
          options={[
            { value: "globe", label: "Globe", icon: <GlobeHemisphereWest size={16} weight={p.projection === "globe" ? "fill" : "regular"} /> },
            { value: "planisphere", label: "Planisphère", icon: <MapTrifold size={16} weight={p.projection === "planisphere" ? "fill" : "regular"} /> },
          ]}
        />
        <div ref={box} className={s.menuBox}>
          <button ref={trigger} type="button" className={s.trigger} aria-expanded={open} aria-controls="calques" onClick={() => setOpen((o) => !o)}>
            <Stack size={16} weight={open ? "fill" : "regular"} />
            <span>{p.layer === "aucune" || !current ? "Calques" : current.label}</span>
          </button>
          {open && (
            <div id="calques" className={s.menu} role="group" aria-label="Calques de la carte">
              <h3>Fond de carte</h3>
              <div className={s.styles}><Segmented label="Fond de carte" value={p.mapStyle} options={STYLES} onChange={p.onStyle} /></div>
              <h3>Couleur des pays</h3>
              <div role="radiogroup" aria-label="Couleur des pays">
                {LAYERS.map((l) => (
                  <button key={l.id} type="button" role="radio" aria-checked={l.id === p.layer} className={s.option} onClick={() => p.onLayer(l.id)}>
                    <span>{l.label}</span>
                    {l.id === p.layer && <Check size={16} />}
                  </button>
                ))}
              </div>
              <h3>Repères</h3>
              <button type="button" role="switch" aria-checked={p.hazards} className={s.option} onClick={() => p.onHazards(!p.hazards)}>
                <span>{p.hazardsBusy ? "Lecture des relevés…" : "Séismes et catastrophes"}</span>
                <i className={s.switch} aria-hidden />
              </button>
            </div>
          )}
        </div>
      </div>
      <div className={s.zoom}>
        <IconButton label="Zoomer" shortcut="+" onClick={() => p.onZoom(0.7)}><Plus size={18} /></IconButton>
        <IconButton label="Dézoomer" shortcut="−" onClick={() => p.onZoom(1 / 0.7)}><Minus size={18} /></IconButton>
        <IconButton label="Voir toute la Terre" shortcut="0" onClick={p.onHome}><Crosshair size={18} /></IconButton>
      </div>
    </>
  );
}
