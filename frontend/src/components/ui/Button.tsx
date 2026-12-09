import type { ButtonHTMLAttributes, ReactNode } from 'react'

type ButtonVariant =
  | 'primary'
  | 'positive'
  | 'tinted'
  | 'neutral'
  | 'destructive'
  | 'ghost'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  fullWidth?: boolean
  loading?: boolean
  children: ReactNode
}

const variantClasses: Record<ButtonVariant, string> = {
  primary: 'bg-obsidian text-white active:opacity-90',
  positive: 'bg-jade text-white active:opacity-90',
  tinted: 'bg-jade-soft text-jade-ink active:opacity-85',
  neutral: 'bg-obsidian-soft text-label-primary active:opacity-85',
  destructive: 'bg-danger-soft text-danger-ink active:opacity-85',
  ghost: 'bg-transparent text-label-secondary active:opacity-70',
}

export function Button({
  variant = 'primary',
  fullWidth = true,
  loading = false,
  disabled,
  className = '',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      disabled={disabled || loading}
      className={[
        'inline-flex h-12 items-center justify-center gap-2 rounded-control px-4 text-[15px] font-semibold transition-transform duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45',
        fullWidth ? 'w-full' : '',
        variantClasses[variant],
        className,
      ].join(' ')}
      {...props}
    >
      {loading ? (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      ) : null}
      {children}
    </button>
  )
}
