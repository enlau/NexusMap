import type { ButtonHTMLAttributes, ReactNode } from 'react'

type Props = Readonly<
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label'> & {
    label: string
    children: ReactNode
  }
>

export function IconButton({
  label,
  children,
  className = '',
  ...props
}: Props) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`icon-button ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}
