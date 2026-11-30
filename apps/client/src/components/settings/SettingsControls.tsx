import type { ReactNode } from 'react';

export function Section({
  title,
  children,
  hint,
}: {
  title: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <section className="mb-6">
      <h3 className="mb-1 text-[11px] font-bold tracking-[0.08em] text-fg-faint uppercase">
        {title}
      </h3>
      {hint && <p className="mb-2.5 text-xs text-fg-muted">{hint}</p>}
      <div className="space-y-3 rounded-2xl border border-line bg-ink-850 p-4 shadow-panel">
        {children}
      </div>
    </section>
  );
}

export function Toggle({
  label,
  description,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label
      className={`flex items-center justify-between gap-4 rounded-xl border border-line bg-ink-800 px-3.5 py-2.5 transition duration-150 ease-out ${
        disabled ? 'opacity-50' : 'cursor-pointer hover:border-line-strong'
      }`}
    >
      <span>
        <span className="block text-sm font-medium text-fg">{label}</span>
        {description && <span className="mt-0.5 block text-xs text-fg-muted">{description}</span>}
      </span>
      <span className="relative inline-flex shrink-0 items-center">
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          className="peer sr-only"
        />
        <span
          className={`flex h-5 w-9 items-center rounded-full p-0.5 transition duration-150 ease-out peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-nexus-400 ${
            checked ? 'bg-brand shadow-brand' : 'bg-ink-600'
          }`}
        >
          <span
            className={`h-4 w-4 rounded-full bg-white shadow transition-transform duration-150 ease-out ${
              checked ? 'translate-x-4' : 'translate-x-0'
            }`}
          />
        </span>
      </span>
    </label>
  );
}

export function RadioGroup<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: Array<{ value: T; label: string; description?: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <div className="space-y-2">
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <label
            key={option.value}
            className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-2.5 transition duration-150 ease-out ${
              selected
                ? 'border-nexus-400 bg-nexus-500/10'
                : 'border-line bg-ink-800 hover:border-line-strong'
            }`}
          >
            <span className="relative mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
              <input
                type="radio"
                checked={selected}
                onChange={() => onChange(option.value)}
                className="peer sr-only"
              />
              <span
                className={`flex h-4 w-4 items-center justify-center rounded-full border transition duration-150 ease-out peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-nexus-400 ${
                  selected ? 'border-nexus-400 bg-nexus-500/20' : 'border-ink-600 bg-ink-900'
                }`}
              >
                {selected && <span className="h-2 w-2 rounded-full bg-nexus-300" />}
              </span>
            </span>
            <span>
              <span className="block text-sm font-medium text-fg">{option.label}</span>
              {option.description && (
                <span className="mt-0.5 block text-xs text-fg-muted">{option.description}</span>
              )}
            </span>
          </label>
        );
      })}
    </div>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  suffix = '',
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="rounded-xl border border-line bg-ink-800 px-3.5 py-2.5">
      <div className="mb-1.5 flex justify-between text-sm text-fg">
        <span className="font-medium">{label}</span>
        <span className="font-mono text-xs text-fg-soft tabular-nums">
          {value}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full cursor-pointer accent-nexus-400"
      />
    </div>
  );
}

export const inputClass =
  'w-full rounded-lg border border-line bg-ink-900 px-3 py-2 text-sm text-fg placeholder-fg-faint outline-none transition duration-150 ease-out focus:border-nexus-400 focus:ring-2 focus:ring-nexus-400/20';

export const buttonClass =
  'cursor-pointer rounded-[10px] bg-brand px-3.5 py-2 text-xs font-semibold text-white shadow-brand transition duration-150 ease-out hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none';

export const secondaryButtonClass =
  'cursor-pointer rounded-[10px] border border-line bg-ink-700 px-3.5 py-2 text-xs font-medium text-fg-soft transition duration-150 ease-out hover:bg-ink-600 hover:text-fg disabled:opacity-50';
