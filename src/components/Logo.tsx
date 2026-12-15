/** La vigie dans son nid-de-pie, longue-vue à l'œil. Une seule couleur : celle du texte. */
export function LogoMark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="10" cy="5" r="3" />
      <path d="M14 4.25 21 2.5v4l-7-1z" />
      <path d="M4.2 9.5h15.6a.8.8 0 0 1 .77 1.02l-1.4 4.9a.8.8 0 0 1-.77.58H5.6a.8.8 0 0 1-.77-.58l-1.4-4.9a.8.8 0 0 1 .77-1.02z" />
      <path d="M10.75 17.5h2.5V23h-2.5z" />
    </svg>
  );
}

export function Logo({ size = 22 }: { size?: number }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 18, fontWeight: 600, lineHeight: 1 }}>
      <LogoMark size={size} />
      Vigie
    </span>
  );
}
