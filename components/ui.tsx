"use client";

import { cn } from "@/lib/utils";

/**
 * Küçük paylaşılan primitifler.
 *
 * shadcn/Radix bilerek kullanılmadı: bu ölçekte (yedi ekran, hepsi tam ekran
 * ve dokunmatik) bağımlılığın getirdiği soyutlama katmanı kazandırdığından
 * fazlasını götürüyordu. Buradaki her şey birkaç satır.
 */

type ButtonVariant = "primary" | "ghost" | "danger" | "success" | "subtle";
type ButtonSize = "sm" | "md" | "lg";

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-pitch text-[#04140b] hover:bg-[#48ea82] active:bg-[#22c95c] font-semibold",
  success:
    "bg-evet/15 text-evet border border-evet/40 hover:bg-evet/25 font-semibold",
  danger:
    "bg-hayir/15 text-hayir border border-hayir/40 hover:bg-hayir/25 font-semibold",
  ghost:
    "bg-surface text-fg border border-border hover:bg-surface-hi hover:border-[#2f4239]",
  subtle: "bg-transparent text-muted hover:text-fg hover:bg-surface",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "text-sm px-3 py-1.5 rounded-md gap-1.5",
  md: "text-base px-4 py-2.5 rounded-lg gap-2",
  lg: "text-lg px-6 py-3.5 rounded-xl gap-2.5",
};

export function Button({
  variant = "ghost",
  size = "md",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center transition-colors select-none",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pitch",
        "disabled:opacity-40 disabled:pointer-events-none",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    />
  );
}

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "bg-surface border border-border rounded-xl p-4",
        className,
      )}
      {...props}
    />
  );
}

export function Label({
  className,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn(
        "block text-xs font-semibold uppercase tracking-wider text-muted mb-2",
        className,
      )}
      {...props}
    />
  );
}

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "w-full bg-bg-elev border border-border rounded-lg px-3 py-2.5 text-fg",
        "placeholder:text-muted/60",
        "focus:outline-none focus:border-pitch focus:ring-1 focus:ring-pitch",
        className,
      )}
      {...props}
    />
  );
}

/** Seçenek grubu — zorluk, mod, süre seçimleri için. */
export function SegmentedControl<T extends string | number>({
  value,
  options,
  onChange,
  className,
}: {
  value: T;
  options: { value: T; label: string; hint?: string }[];
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div className={cn("grid gap-2", className)} style={gridCols(options.length)}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            onClick={() => onChange(opt.value)}
            className={cn(
              "rounded-lg border px-3 py-2.5 text-center transition-colors",
              active
                ? "border-pitch bg-pitch/12 text-fg"
                : "border-border bg-bg-elev text-muted hover:text-fg hover:border-[#2f4239]",
            )}
          >
            <span className="block text-sm font-semibold">{opt.label}</span>
            {opt.hint && (
              <span className="block text-[11px] text-muted mt-0.5">{opt.hint}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function gridCols(count: number): React.CSSProperties {
  return { gridTemplateColumns: `repeat(${Math.min(count, 4)}, minmax(0, 1fr))` };
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-block size-4 rounded-full border-2 border-current border-t-transparent animate-spin",
        className,
      )}
      aria-hidden
    />
  );
}
