import { expect, test } from 'claude-code/testing'
import { overview } from './overview'
import type { RepoView } from './overview'
import type { Task, Turn } from '../types'

const T0 = Date.parse('2026-12-07T09:00:00Z')
const turn = (extra: Partial<Turn>): Turn => ({ prompt: 'make /progress inline', at: T0, ms: 1000, counts: { read: 1, cmd: 1, edit: 2, agent: 0, web: 0, failed: 0 }, files: [], agents: [], commits: 1, findings: [], prs: [], branches: [], ...extra })
const pr = (number: number, state: string, title = `PR ${number}`) => ({ number, title, url: `https://x/pull/${number}`, state, status: state === 'MERGED' ? '{ok:merged}' : '{warn:needs review}' })
const repo = (extra: Partial<RepoView> = {}): RepoView => ({ title: 'stainedglass', branch: 'progress-inline', isRepo: true, headline: null, change: null, plan: [], todo: [], git: { unpushed: 0, dirty: 0, lastCommit: null }, prs: [], ...extra })
const json = (x: unknown) => JSON.stringify(x)
const titled = (rows: any[], title: string) => rows.find(r => r.block?.title === title || r.title === title)

test('the overview leads with a banner naming the project, its branch and what the session is working on', () => {
  const rows = overview(repo(), [turn({})], [], T0 + 60_000)
  const banner = rows[0]!.block as any
  expect(banner.type).toBe('banner')
  expect(banner.title).toBe('stainedglass · progress-inline')
  expect(json(banner.lines)).toContain('make /progress inline')
})

test('pull requests split into shipped and in review, each row a link', () => {
  const rows = overview(repo({ prs: [pr(4, 'MERGED'), pr(7, 'MERGED'), pr(9, 'OPEN')] }), [turn({})], [], T0)
  expect(titled(rows, 'Shipped').prs.map((p: any) => p.number)).toEqual([7, 4])
  expect(titled(rows, 'In review').prs.map((p: any) => p.url)).toEqual(['https://x/pull/9'])
})

test('still to do gathers what the last reply left, open tasks, what waits on you and loose repo state', () => {
  const tasks: Task[] = [{ id: '1', subject: 'Write the overview', status: 'in_progress', blockedBy: [] }, { id: '2', subject: 'Done thing', status: 'completed', blockedBy: [] }]
  const turns = [turn({ todos: ['Old item'] }), turn({ todos: ['Regenerate docs/edit.svg'], decision: 'Delete the merged branches?', tests: { pass: 3, fail: 1 } })]
  const rows = overview(repo({ git: { unpushed: 2, dirty: 3, lastCommit: null }, todo: ['▶ {id:02-02} Evaluator'] }), turns, tasks, T0)
  const lines = json(titled(rows, 'Still to do').block.lines)
  for (const want of ['Delete the merged branches?', 'waiting on you', 'Regenerate docs/edit.svg', 'Write the overview', '02-02', '1 test failing', '2 unpushed', '3 uncommitted']) expect(lines).toContain(want)
  expect(lines).not.toContain('Old item')
  expect(lines).not.toContain('Done thing')
})

test('the arc strip runs from what shipped, through what is in review, to what is left', () => {
  const rows = overview(repo({ prs: [pr(4, 'MERGED', 'Palette'), pr(9, 'OPEN', 'Inline progress')] }), [turn({ todos: ['Update README'] })], [], T0)
  const strip = rows.find(r => r.block?.type === 'phases')!.block as any
  expect(strip.steps.map((s: any) => s.status)).toEqual(['complete', 'current', 'locked'])
  expect(strip.steps[1].name).toContain('Inline progress')
  const gauge = rows.find(r => r.block?.type === 'gauge')!.block as any
  expect([gauge.value, gauge.max]).toEqual([1, 3])
})

test('a project plan draws its own phases and table instead of the arc strip', () => {
  const plan = [{ type: 'phases', steps: [{ name: '1 Core', status: 'current' }] }, { type: 'table', title: 'Phases', header: ['p'], rows: [['1']] }] as any
  const rows = overview(repo({ plan, headline: '{measure:1 / 2} plans' }), [turn({})], [], T0)
  expect(rows.filter(r => r.block?.type === 'phases')).toHaveLength(1)
  expect(titled(rows, 'Phases')).toBeTruthy()
  expect(json(rows[0]!.block)).toContain('{measure:1 / 2} plans')
})

test('there is no turn-by-turn table; an investigation shows what it found instead', () => {
  const turns = [turn({ counts: { read: 4, cmd: 2, edit: 0, agent: 1, web: 0, failed: 0 }, commits: 0, findings: [{ title: 'Root cause', tone: 'find' }] })]
  const rows = overview(repo(), turns, [], T0)
  expect(json(rows)).not.toMatch(/"Turns"|Last \d+ of/)
  expect(json(titled(rows, 'Found').block.lines)).toContain('Root cause')
})

test('with nothing left, still to do says so plainly', () => {
  const rows = overview(repo(), [turn({})], [], T0)
  expect(json(titled(rows, 'Still to do').block.lines)).toContain('nothing left')
})
