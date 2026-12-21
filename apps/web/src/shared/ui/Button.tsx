import type { ButtonHTMLAttributes } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "grad";
};

export function Button({ variant = "primary", className = "", ...props }: Props) {
  const base =
    "inline-flex items-center justify-center rounded-none px-4 py-2 text-[14px] font-bold tracking-[0.01em] transition disabled:opacity-45";
  const styles =
    variant === "grad"
      ? "btn-grad"
      : variant === "primary"
        ? "solid-btn"
        : "ghost-btn";
  return <button className={`${base} ${styles} ${className}`} {...props} />;
}
