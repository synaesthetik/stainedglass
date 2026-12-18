import { TEXT_PROPS } from './draw'
import type { Style } from './draw'

export type Part = 'color' | 'backgroundColor'
export type Role = { style: Style; label: string; part: Part }
export type Colours = Partial<Record<Style, string>>

export const GROUPS: { title: string; roles: Role[] }[] = [
  {
    title: 'Frames',
    roles: [
      { style: 'find', label: 'findings', part: 'color' },
      { style: 'change', label: 'changes', part: 'color' },
      { style: 'risk', label: 'risks', part: 'color' },
      { style: 'bad', label: 'danger', part: 'color' },
      { style: 'plan', label: 'plans', part: 'color' },
      { style: 'ok', label: 'done', part: 'color' },
      { style: 'decision', label: 'questions', part: 'color' },
      { style: 'frame', label: 'other', part: 'color' },
    ],
  },
  {
    title: 'Inline',
    roles: [
      { style: 'code', label: 'code', part: 'color' },
      { style: 'path', label: 'paths', part: 'color' },
      { style: 'count', label: 'numbers', part: 'color' },
      { style: 'lead', label: 'lead-ins', part: 'color' },
      { style: 'link', label: 'links', part: 'color' },
      { style: 'bullet', label: 'bullets', part: 'color' },
    ],
  },
  {
    title: 'Shading',
    roles: [
      { style: 'mark', label: 'highlighter', part: 'backgroundColor' },
      { style: 'reply', label: 'reply chip', part: 'backgroundColor' },
    ],
  },
]

export const ROLES = GROUPS.flatMap(g => g.roles)

const NAMES = ['red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white', 'gray']
const HEXES = ['#e06c75', '#98c379', '#e5c07b', '#61afef', '#c678dd', '#56b6c2', '#e5a04b', '#b8a557']
export const PALETTE = [...NAMES.flatMap(n => (n === 'gray' ? [n] : [n, `${n}Bright`])), ...HEXES]
// Fills for the shading roles: dark ones first, then the bright ones. All hex, so the text on them can be worked out.
export const FILLS = ['#4a3d1c', '#4a2f1c', '#1f4a4f', '#1f3a5c', '#2e3d22', '#3d2645', '#4a2228', '#2e3440', ...HEXES]

// Dark text on a bright fill, light text on a dark one.
export const textOn = (fill: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(fill.slice(i, i + 2), 16))
  return 0.299 * r! + 0.587 * g! + 0.114 * b! > 140 ? '#1c1c1c' : '#f0f0f0'
}

const DEFAULTS = Object.fromEntries(ROLES.map(r => [r.style, { ...TEXT_PROPS[r.style] }])) as Record<Style, (typeof TEXT_PROPS)[Style]>

export const defaultOf = (r: Role) => DEFAULTS[r.style]![r.part]!

// Each role's colour, with the picks laid over the defaults; TEXT_PROPS is what every drawing reads.
export function applyColours(picked: Colours) {
  for (const r of ROLES) {
    const pick = picked[r.style]
    const over = !pick ? {} : r.part === 'backgroundColor' && pick.startsWith('#') ? { backgroundColor: pick, color: textOn(pick) } : { [r.part]: pick }
    TEXT_PROPS[r.style] = { ...DEFAULTS[r.style], ...over }
  }
}

export const choicesFor = (r: Role, current: string) => [...new Set([defaultOf(r), ...(r.part === 'backgroundColor' ? FILLS : PALETTE), current])]

// The colour a step left (-1) or right (+1) from the current one lands on, wrapping at the ends.
export function stepColour(r: Role, current: string, by: number) {
  const list = choicesFor(r, current)
  return list[(list.indexOf(current) + by + list.length) % list.length]!
}

// The configure pane's rows, top to bottom, by element key.
export const STOPS = [...ROLES.map(r => `colour:${r.style}`), 'anchors', 'highlight', 'reset', 'done']

export type Arrow = { focus: string } | { step: number } | { open: string } | { pick: string } | { close: true }

// What a key does in the pane. With every list closed, up and down move between rows, right opens a colour
// row's list and left or right flips a switch. In an open list (`open` names its role, each choice keyed
// `pick:<role>:<value>`) up and down move between choices, right picks, and left or escape closes it.
export function arrow(focused: string | undefined, key: string, open?: string): Arrow | null {
  if (open) {
    const role = ROLES.find(r => r.style === open)!
    const value = focused?.startsWith(`pick:${open}:`) ? focused.slice(`pick:${open}:`.length) : undefined
    if (key === 'left' || key === 'escape') return { close: true }
    if (key === 'right' && value) return { pick: value }
    if (key !== 'up' && key !== 'down') return null
    const list = choicesFor(role, value ?? defaultOf(role))
    const at = value ? list.indexOf(value) : 0
    return { focus: `pick:${open}:${list[Math.min(list.length - 1, Math.max(0, at + (key === 'down' ? 1 : -1)))]}` }
  }
  const at = focused ? STOPS.indexOf(focused) : -1
  if (key === 'up' || key === 'down') return { focus: STOPS[at < 0 ? 0 : Math.min(STOPS.length - 1, Math.max(0, at + (key === 'down' ? 1 : -1)))]! }
  if (key === 'right' && focused?.startsWith('colour:')) return { open: focused.slice('colour:'.length) }
  if ((key === 'left' || key === 'right') && (focused === 'anchors' || focused === 'highlight')) return { step: key === 'right' ? 1 : -1 }
  return null
}
