import type { CSSProperties, Ref } from 'react'
import {
  getNodeColorTheme,
  type NodeColorTheme,
} from '../../model/nodeColorThemes'

type ThemeStyle = CSSProperties &
  Readonly<{
    '--nm-node-background': string
    '--nm-node-foreground': string
  }>

export function NodeCard({
  label,
  colorTheme,
  content,
  ref,
}: Readonly<{
  label: string
  content?: string | null | undefined
  colorTheme?: NodeColorTheme | undefined
  ref?: Ref<HTMLDivElement>
}>) {
  const theme = getNodeColorTheme(colorTheme)
  const style: ThemeStyle | undefined = theme
    ? {
        '--nm-node-background': theme.background,
        '--nm-node-foreground': theme.foreground,
      }
    : undefined
  return (
    <div
      ref={ref}
      className={`node-card flex flex-col justify-center px-5 py-2${theme ? ' node-card-themed' : ''}`}
      data-color-theme={theme?.id ?? 'system'}
      style={style}
    >
      <span
        className={`mb-1 font-mono text-[10px] uppercase tracking-widest ${theme ? 'text-inherit' : 'text-muted'}`}
      >
        Topic
      </span>
      <span className="node-text text-body-sm font-medium">{label}</span>
      {content && <p className="node-text mt-2 text-body-sm">{content}</p>}
    </div>
  )
}
