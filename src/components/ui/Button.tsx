import { useLayoutEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md' | 'lg'

const variants: Record<Variant, string> = {
  primary: 'border-transparent bg-accent text-accent-fg hover:bg-accent-dim active:bg-accent-dim',
  secondary: 'border-line bg-surface text-ink hover:border-control hover:bg-surface-2 active:bg-surface-2',
  ghost: 'border-transparent text-muted hover:bg-surface-2 hover:text-ink active:bg-surface-2',
  danger: 'border-danger/25 bg-danger/8 text-danger hover:bg-danger/14 active:bg-danger/14',
}

const sizes: Record<Size, string> = {
  sm: 'h-8 gap-1.5 rounded-lg px-3 text-xs',
  md: 'h-10 gap-2 rounded-xl px-4 text-sm',
  lg: 'h-12 gap-2 rounded-xl px-6 text-base',
}

export function buttonClass(variant: Variant = 'secondary', size: Size = 'md', className?: string) {
  return cn(
    'inline-flex shrink-0 items-center justify-center whitespace-nowrap border font-medium max-lg:min-h-11',
    'press disabled:pointer-events-none disabled:opacity-50',
    variants[variant],
    sizes[size],
    className,
  )
}

export function Button({
  variant,
  size,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant
  size?: Size
  children?: ReactNode
}) {
  const button = useRef<HTMLButtonElement>(null)
  const hadFocus = useRef(false)
  // The browser drops the focus of a button that is switched off while it works.
  useLayoutEffect(() => {
    if (rest.disabled) hadFocus.current = document.activeElement === button.current
    else if (hadFocus.current) {
      hadFocus.current = false
      if (document.activeElement === document.body) button.current!.focus({ preventScroll: true })
    }
  }, [rest.disabled])

  return (
    <button ref={button} className={buttonClass(variant, size, className)} {...rest}>
      {children}
    </button>
  )
}
