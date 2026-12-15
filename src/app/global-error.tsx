"use client";

import "./globals.css";
import ErrorPage from "./error";

/** Remplace toute la page, gabarit racine compris : elle pose donc ses propres balises html et body. */
export default function GlobalError(props: { error: unknown; retry: () => void }) {
  return (
    <html lang="fr">
      <body style={{ margin: 0 }}>
        <title>Erreur · Vigie</title>
        <ErrorPage {...props} />
      </body>
    </html>
  );
}
