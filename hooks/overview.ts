import type { Block } from './draw'
import { lead } from './arc'
import type { Gathered, PrLink } from './progress'
import type { Task, Turn } from '../types'

export type RepoView = Omit<Gathered, 'snap'>
export type Row = { block: Block; title?: undefined; prs?: undefined } | { block?: undefined; title: string; prs: PrLink[] }

const SHIPPED_SHOWN = 6
const STRIP_TODOS = 3
const FOUND_SHOWN = 8
const FINDING_STYLE: Record<string, string> = { find: 'find', ok: 'ok', warn: 'risk', bad: 'bad', change: 'change' }

const short = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1).trimEnd() + '…')
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const hhmm = (ms: number) => new Date(ms).toISOString().slice(11, 16) + 'Z'

function leftByReplies(turns: Turn[]): string[] {
  for (let i = turns.length - 1; i >= 0; i--) if (turns[i]!.todos?.length) return turns[i]!.todos!
  return []
}

function stillToDo(repo: RepoView | null, turns: Turn[], tasks: Task[]): string[] {
  const last = turns[turns.length - 1]
  const tests = [...turns].reverse().find(t => t.tests)?.tests
  const open = tasks.filter(t => t.status !== 'completed')
  const lines = [
    ...(last?.decision ? [`{warn:◆} ${short(last.decision, 100)} {info:· waiting on you}`] : []),
    ...(tests?.fail ? [`{bad:▲} {bad:${plural(tests.fail, 'test')} failing}`] : []),
    ...open.map(t => (t.status === 'in_progress' ? `{id:●} ${short(t.activeForm ?? t.subject, 100)} {info:· in progress}` : `{info:○} ${short(t.subject, 100)}`)),
    ...leftByReplies(turns).map(x => `{id:●} ${short(x, 100)}`),
    ...(repo?.todo ?? []).map(x => `{id:▶} ${x}`),
    ...(repo?.git.unpushed ? [`{warn:▲} {warn:${repo.git.unpushed} unpushed} ${repo.git.unpushed === 1 ? 'commit' : 'commits'} on {id:${repo.branch}}`] : []),
    ...(repo?.git.dirty ? [`{warn:▲} {warn:${repo.git.dirty} uncommitted} ${repo.git.dirty === 1 ? 'file' : 'files'}`] : []),
  ]
  return lines.length ? lines : ['{ok:✓} nothing left that this session knows of']
}

function arcStrip(prs: PrLink[], left: string[]): Block[] {
  const shipped = prs.filter(p => p.state === 'MERGED').sort((a, b) => a.number - b.number)
  const review = prs.filter(p => p.state === 'OPEN').sort((a, b) => a.number - b.number)
  const steps = [
    ...shipped.map(p => ({ name: `#${p.number} ${short(p.title, 30)}`, status: 'complete' as const })),
    ...review.map(p => ({ name: `#${p.number} ${short(p.title, 30)}`, status: 'current' as const })),
    ...left.slice(0, STRIP_TODOS).map(x => ({ name: short(x, 30), status: 'locked' as const })),
  ]
  if (steps.length < 2) return []
  const total = shipped.length + review.length + left.length
  return [
    { type: 'phases', steps },
    { type: 'gauge', label: 'Shipped', value: shipped.length, max: total, caption: `${shipped.length} shipped · ${review.length} in review · ${left.length} to do` },
  ]
}

export function overview(repo: RepoView | null, turns: Turn[], tasks: Task[], now: number): Row[] {
  const asked = turns.find(t => !t.prompt.startsWith('↳'))?.prompt
  const prs = repo?.prs ?? []
  const banner: Block = {
    type: 'banner',
    title: repo ? `${repo.title} · ${repo.branch}` : 'This session',
    lines: [
      ...(repo?.headline ? [repo.headline] : []),
      ...(asked ? [`{info:working on} ${short(asked, 90)}`] : []),
      [`{info:as of ${hhmm(now)}}`, ...(repo?.change ? [repo.change] : [])].join(' · '),
    ],
  }
  const left = [...leftByReplies(turns), ...tasks.filter(t => t.status !== 'completed').map(t => t.subject)]
  const rows: Row[] = [{ block: banner }, ...(repo?.plan.length ? repo.plan : arcStrip(prs, left)).map(block => ({ block }))]
  const shipped = prs.filter(p => p.state === 'MERGED').sort((a, b) => b.number - a.number)
  const review = prs.filter(p => p.state === 'OPEN').sort((a, b) => a.number - b.number)
  if (review.length) rows.push({ title: 'In review', prs: review })
  if (shipped.length) rows.push({ title: 'Shipped', prs: shipped.slice(0, SHIPPED_SHOWN) })
  rows.push({ block: { type: 'box', title: 'Still to do', lines: stillToDo(repo, turns, tasks) } })
  if (turns.length && lead(turns) === 'arc') {
    const found = turns.flatMap(t => t.findings.map(f => `{${FINDING_STYLE[f.tone] ?? 'id'}:●} ${short(f.title, 90)}`))
    if (found.length) rows.push({ block: { type: 'box', title: 'Found', lines: found.slice(-FOUND_SHOWN) } })
  }
  return rows
}
