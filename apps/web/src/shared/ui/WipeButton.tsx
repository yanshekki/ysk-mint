import type { ReactNode } from "react";
import { LocaleLink } from "../../app/LocaleLink.tsx";

type WipeVariant = "primary" | "secondary" | "ink";

function Arrow() {
  return (
    <span className="btn-wipe__arrow" aria-hidden="true">
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
        <path d="M2.5 8H13.5M13.5 8L9 3.5M13.5 8L9 12.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="square" />
      </svg>
    </span>
  );
}

export function WipeButton({
  children,
  to,
  href,
  external,
  onClick,
  variant = "primary",
  size,
  className = "",
  type = "button",
  disabled,
}: {
  children: ReactNode;
  to?: string;
  href?: string;
  external?: boolean;
  onClick?: () => void;
  variant?: WipeVariant;
  size?: "sm";
  className?: string;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
}) {
  const cls = ["btn-wipe", `btn-wipe--${variant}`, size === "sm" ? "btn-wipe--sm" : "", className].filter(Boolean).join(" ");
  if (to) {
    return (
      <LocaleLink to={to} className={cls}>
        <span>{children}</span>
        <Arrow />
      </LocaleLink>
    );
  }
  if (href) {
    return (
      <a
        href={href}
        className={cls}
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      >
        <span>{children}</span>
        <Arrow />
      </a>
    );
  }
  return (
    <button type={type} className={cls} onClick={onClick} disabled={disabled}>
      <span>{children}</span>
      <Arrow />
    </button>
  );
}
