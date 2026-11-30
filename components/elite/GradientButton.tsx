import type { ButtonHTMLAttributes, ReactNode } from 'react';

/** Nested circular arrow chip used inside gradient CTAs. Presentational. */
export function ArrowChip({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`grid h-9 w-9 place-items-center rounded-full bg-black/20 ${className}`}
    >
      <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4">
        <path d="M5 12h13M13 6l6 6-6 6" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

export interface GradientButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  /** Show the trailing circular arrow chip. */
  withArrow?: boolean;
}

/**
 * Emerald gradient CTA button (`.tm-cta` + press physics). Pure presentation —
 * forwards every native button prop (type, disabled, onClick…) untouched so
 * callers keep full control of behavior.
 */
export function GradientButton({ children, withArrow = false, className = '', ...rest }: GradientButtonProps) {
  return (
    <button
      {...rest}
      className={`tm-cta tm-press relative flex w-full items-center justify-center gap-3 rounded-2xl px-6 text-base font-bold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#050505] disabled:opacity-40 disabled:shadow-none ${className}`}
    >
      <span>{children}</span>
      {withArrow ? <ArrowChip /> : null}
    </button>
  );
}
