import type { ButtonHTMLAttributes, ReactNode } from "react";
import { DOMAIN } from "@/lib/domains";
import type { Domain } from "@/lib/types";
import s from "./ui.module.css";

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost"; icon?: ReactNode };

export function Button({ variant = "secondary", icon, children, className, ...rest }: ButtonProps) {
  return (
    <button type="button" className={cx(s.button, s[variant], className)} {...rest}>
      {icon}
      {children}
    </button>
  );
}

/** Bouton icône seule : `label` sert de nom accessible et d'infobulle. */
export function IconButton({ label, shortcut, children, className, active, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; shortcut?: string; active?: boolean }) {
  return (
    <button type="button" className={cx(s.iconButton, active && s.active, className)} aria-label={label} aria-pressed={active} {...rest}>
      {children}
      <span className={s.tip} aria-hidden>
        {label}
        {shortcut && <Kbd>{shortcut}</Kbd>}
      </span>
    </button>
  );
}

export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string; icon?: ReactNode }[]; onChange(v: T): void }) {
  return (
    <div className={s.segmented} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} className={cx(s.segment, o.value === value && s.segmentOn)} onClick={() => onChange(o.value)}>
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const Kbd = ({ children }: { children: ReactNode }) => <kbd className={s.kbd}>{children}</kbd>;

/** Pastille de couleur + nom du domaine : la couleur ne porte jamais le sens toute seule. */
export function DomainTag({ domain }: { domain: Domain }) {
  return (
    <span className={s.tag}>
      <i style={{ background: DOMAIN[domain].color }} />
      {DOMAIN[domain].label}
    </span>
  );
}
