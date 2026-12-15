"use client";

import { useEffect } from "react";
import { FullState } from "@/components/states";
import { Button } from "@/components/ui";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <FullState
      mood="inquiete"
      title="Vigie a perdu le cap"
      text="L'écran n'a pas pu s'afficher. Vérifiez votre connexion, puis réessayez. Si cela se reproduit, rechargez la page."
      action={<><Button variant="primary" onClick={() => retry()}>Réessayer</Button><Button onClick={() => window.location.assign("/")}>Recharger Vigie</Button></>}
      reference={error instanceof Error && "digest" in error ? String(error.digest) : undefined}
    />
  );
}
