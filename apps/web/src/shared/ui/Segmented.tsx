export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: { value: T; label: string; disabled?: boolean }[];
  value: T;
  onChange: (v: T) => void;
  ariaLabel: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="inline-flex rounded-none border border-border bg-bg-subtle p-0.5"
    >
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          disabled={o.disabled}
          onClick={() => onChange(o.value)}
          className={`rounded-none px-3 py-1 text-[13px] font-bold ${
            value === o.value ? "bg-brand-blue text-white" : "text-text-sub hover:text-text-main"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
