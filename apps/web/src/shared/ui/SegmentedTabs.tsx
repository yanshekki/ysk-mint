import type { ReactNode } from "react";
import { LocaleLink } from "../../app/LocaleLink.tsx";

export type SegTabItem<T extends string = string> = {
  id: T;
  label: ReactNode;
  badge?: ReactNode;
  href?: string;
};

export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
}: {
  items: SegTabItem<T>[];
  value: T;
  onChange?: (next: T) => void;
  ariaLabel?: string;
}) {
  return (
    <div className="seg-tabs" role="tablist" aria-label={ariaLabel}>
      {items.map((item) => {
        const on = item.id === value;
        const cls = `seg-tab${on ? " is-on" : ""}`;
        const inner = (
          <>
            <span>{item.label}</span>
            {item.badge != null ? <span className="seg-tab-badge">{item.badge}</span> : null}
          </>
        );
        if (item.href) {
          return (
            <LocaleLink key={item.id} to={item.href} role="tab" aria-selected={on} className={cls}>
              {inner}
            </LocaleLink>
          );
        }
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={on}
            className={cls}
            onClick={() => onChange?.(item.id)}
          >
            {inner}
          </button>
        );
      })}
    </div>
  );
}
