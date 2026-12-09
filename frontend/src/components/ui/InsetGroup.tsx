import type { ReactNode } from 'react'

interface InsetGroupProps {
  title?: string
  footer?: string
  children: ReactNode
  className?: string
}

export function InsetGroup({
  title,
  footer,
  children,
  className = '',
}: InsetGroupProps) {
  return (
    <section className={className}>
      {title ? (
        <h2 className="mb-1.5 px-4 text-[12px] font-semibold uppercase tracking-[0.04em] text-label-tertiary">
          {title}
        </h2>
      ) : null}
      <div className="overflow-hidden rounded-card bg-bg-card divide-y-[0.5px] divide-separator">
        {children}
      </div>
      {footer ? (
        <p className="mt-1.5 px-4 text-[12px] leading-relaxed text-label-secondary">
          {footer}
        </p>
      ) : null}
    </section>
  )
}
