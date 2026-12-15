import type { Metadata } from "next";
import Link from "next/link";
import { FullState } from "@/components/states";
import ui from "@/components/ui.module.css";

export const metadata: Metadata = { title: "Page introuvable" };

export default function NotFound() {
  return (
    <FullState
      mood="cherche"
      title="Rien à l'horizon"
      text="Cette adresse ne mène nulle part dans Vigie. Le lien est peut-être incomplet ou ancien."
      action={<Link href="/" className={`${ui.button} ${ui.primary}`}>Retour à la carte</Link>}
    />
  );
}
