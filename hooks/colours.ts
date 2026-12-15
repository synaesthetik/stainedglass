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

const DEFAULTS = Object.fromEntries(ROLES.map(r => [r.style, { ...TEXT_PROPS[r.style] }])) as Record<Style, (typeof TEXT_PROPS)[Style]>

export const defaultOf = (r: Role) => DEFAULTS[r.style]![r.part]!

// Each role's colour, with the picks laid over the defaults; TEXT_PROPS is what every drawing reads.
export function applyColours(picked: Colours) {
  for (const r of ROLES) TEXT_PROPS[r.style] = { ...DEFAULTS[r.style], ...(picked[r.style] ? { [r.part]: picked[r.style] } : {}) }
}

export const choicesFor = (r: Role, current: string) => [...new Set([defaultOf(r), current, ...PALETTE])]
