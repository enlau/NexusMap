/** Stable tokens: background hex values also identify these themes in Laravel style.color. */
export const NODE_COLOR_THEMES = Object.freeze([
  Object.freeze({
    id: 'soft-mint',
    label: 'Soft Mint',
    background: '#DCEDE4',
    foreground: '#203D30',
  }),
  Object.freeze({
    id: 'muted-slate-blue',
    label: 'Muted Slate Blue',
    background: '#DEE5F0',
    foreground: '#29384F',
  }),
  Object.freeze({
    id: 'clay-neutral',
    label: 'Clay Neutral',
    background: '#EEE2D8',
    foreground: '#49352A',
  }),
  Object.freeze({
    id: 'rose-dust',
    label: 'Rose Dust',
    background: '#F0DFE3',
    foreground: '#512D39',
  }),
  Object.freeze({
    id: 'lavender-mist',
    label: 'Lavender Mist',
    background: '#E8E2F2',
    foreground: '#3D3055',
  }),
] as const)

export type NodeColorTheme = (typeof NODE_COLOR_THEMES)[number]['id']

export function getNodeColorTheme(id: NodeColorTheme | undefined) {
  return NODE_COLOR_THEMES.find((theme) => theme.id === id)
}

export function themeFromColor(
  color: string | undefined,
): NodeColorTheme | undefined {
  return NODE_COLOR_THEMES.find(
    (theme) => theme.background === color?.toUpperCase(),
  )?.id
}

/** Sample once at command creation; redo reuses the stored node and never rerolls. */
export function randomNodeColorTheme(
  random: () => number = Math.random,
): NodeColorTheme {
  return (
    NODE_COLOR_THEMES[Math.floor(random() * NODE_COLOR_THEMES.length)]?.id ??
    NODE_COLOR_THEMES[0].id
  )
}
