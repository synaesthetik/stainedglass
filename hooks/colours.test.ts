import { expect, test } from 'claude-code/testing'
import { applyColours, arrow, choicesFor, ROLES, stepColour, STOPS } from './colours'
import { TEXT_PROPS } from './draw'

const role = (style: string) => ROLES.find(r => r.style === style)!

test('up and down move between the pane rows, stopping at the ends; with nothing focused they start at the top', () => {
  expect(arrow('colour:find', 'down')).toEqual({ focus: 'colour:change' })
  expect(arrow('colour:change', 'up')).toEqual({ focus: 'colour:find' })
  expect(arrow('colour:find', 'up')).toEqual({ focus: 'colour:find' })
  expect(arrow('done', 'down')).toEqual({ focus: 'done' })
  expect(arrow(undefined, 'down')).toEqual({ focus: STOPS[0] })
  expect(arrow('highlight', 'down')).toEqual({ focus: 'reset' })
})

test('right opens a colour row\'s list; on a switch it flips it; left on a closed row and keys on the buttons are left to the pane', () => {
  expect(arrow('colour:find', 'right')).toEqual({ open: 'find' })
  expect(arrow('anchors', 'left')).toEqual({ step: -1 })
  expect(arrow('colour:find', 'left')).toBeNull()
  expect(arrow('reset', 'right')).toBeNull()
  expect(arrow('colour:find', 'return')).toBeNull()
  expect(arrow(undefined, 'right')).toBeNull()
})

test('in an open list up and down move between its choices, right picks, and left or escape closes it', () => {
  const list = choicesFor(role('find'), 'blueBright')
  expect(arrow(`pick:find:${list[0]}`, 'down', 'find')).toEqual({ focus: `pick:find:${list[1]}` })
  expect(arrow(`pick:find:${list[0]}`, 'up', 'find')).toEqual({ focus: `pick:find:${list[0]}` })
  expect(arrow('pick:find:magenta', 'right', 'find')).toEqual({ pick: 'magenta' })
  expect(arrow('pick:find:magenta', 'left', 'find')).toEqual({ close: true })
  expect(arrow('pick:find:magenta', 'escape', 'find')).toEqual({ close: true })
})

test('a colour steps through the default and the palette, wrapping at both ends', () => {
  expect(stepColour(role('change'), '#c678dd', 1)).toBe('red')
  expect(stepColour(role('change'), 'red', -1)).toBe('#c678dd')
  expect(stepColour(role('find'), 'blueBright', -1)).toBe('#b8a557')
  expect(stepColour(role('find'), '#b8a557', 1)).toBe('blueBright')
})

test('a shading role offers dark and bright fills, all hex, so its text colour can be worked out', () => {
  const fills = choicesFor(role('mark'), '#4a3d1c')
  expect(fills[0]).toBe('#4a3d1c')
  expect(fills).toEqual(expect.arrayContaining(['#e5c07b', '#1f4a4f', '#2e3440']))
  expect(fills.every(f => f.startsWith('#'))).toBe(true)
})

test('a picked fill takes dark text when it is bright and light text when it is dark; the default keeps its own', () => {
  applyColours({ mark: '#e5c07b' })
  expect(TEXT_PROPS.mark).toEqual({ color: '#1c1c1c', backgroundColor: '#e5c07b' })
  applyColours({ mark: '#1f4a4f' })
  expect(TEXT_PROPS.mark.color).toBe('#f0f0f0')
  applyColours({})
  expect(TEXT_PROPS.mark).toEqual({ color: '#f0d58a', backgroundColor: '#4a3d1c' })
})
