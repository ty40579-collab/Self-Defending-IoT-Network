/**
 * components/PageHeader.tsx
 * ------------------------------------------------------------
 * Every page opens with the same instrument header: two-digit
 * index, oversized title, optional right-hand actions, and a
 * ghost numeral bleeding off the right edge.
 */

import type { ReactNode } from "react";
import grain from "@/assets/panel-grain.jpg";

export function PageHeader({
  idx,
  title,
  kicker,
  description,
  actions,
  children,
}: {
  idx: string;
  title: string;
  kicker: string;
  description?: string;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="page-head grain px-4 pb-6 pt-8 sm:px-6 lg:pb-7 lg:pt-11">
      <img
        src={grain}
        alt=""
        aria-hidden
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[0.16] mix-blend-overlay"
      />
      <span className="page-numeral" aria-hidden>
        {idx}
      </span>
      <div className="relative max-w-5xl">
        <div className="flex flex-wrap items-center gap-3">
          <span className="idx">{idx} /</span>
          <span className="label">{kicker}</span>
        </div>
        <h2 className="h-display mt-3 text-[clamp(30px,5vw,58px)] text-ink">
          {title}
        </h2>
        {description && (
          <p className="mt-3 max-w-2xl text-[13.5px] leading-relaxed text-dim">
            {description}
          </p>
        )}
        {actions && <div className="mt-5 flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </header>
  );
}

/** Standard page body gutter. */
export function Body({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`stagger space-y-4 px-4 py-5 sm:px-6 lg:py-6 ${className}`}>
      {children}
    </div>
  );
}
