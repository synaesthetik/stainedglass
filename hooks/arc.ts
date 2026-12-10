import { plain, splitOptions } from './gates'
import { splitSections } from './sections'
import type { Tone } from './sections'
import type { Counts, Finding, Turn } from '../types'

export type { Turn }

export type ToolEvent = { tool: string; input: any; output?: string | null; isError?: boolean; tests?: { pass: number; fail: number } | null }
export type Refs = { prs: number[]; branches: string[] }

const PR_URL = /\/pull\/(\d+)/g
const PR_HASH = /(?:^|[\s(])#(\d{1,6})\b/g
const GH_PR = /\bgh\s+pr\s+(?:view|merge|checks|diff|edit|comment|review|close|reopen|ready)\s+(\d+)/g
const union = <T>(a: T[], b: T[]) => [...a, ...b.filter((x, i) => !a.includes(x) && b.indexOf(x) === i)]

function prsIn(text: string, withHash: boolean): number[] {
  const found = [...text.matchAll(PR_URL), ...text.matchAll(GH_PR), ...(withHash ? text.matchAll(PR_HASH) : [])].map(m => [m.index!, Number(m[1])] as const)
  return union([], found.sort((a, b) => a[0] - b[0]).map(([, n]) => n))
}

function pushedBranches(command: string): string[] {
  return [...command.matchAll(/\bgit\s+push\b([^\n;&|]*)/g)].flatMap(m => {
    const [, refspec] = m[1]!.trim().split(/\s+/).filter(t => t && !t.startsWith('-'))
    const branch = refspec?.includes(':') ? refspec.split(':')[1] : refspec
    return branch && branch !== 'HEAD' ? [branch.replace(/^refs\/heads\//, '')] : []
  })
}

export function sessionRefs(turns: Turn[]): Refs {
  return turns.reduce<Refs>((r, t) => ({ prs: union(r.prs, t.prs ?? []), branches: union(r.branches, t.branches ?? []) }), { prs: [], branches: [] })
}

const READ = ['Read', 'Grep', 'Glob', 'LS', 'NotebookRead']
const EDIT = ['Edit', 'Write', 'MultiEdit', 'NotebookEdit']
const AGENT = ['Agent', 'Task']
const WEB = ['WebSearch', 'WebFetch']
const FINDING_TONES: Tone[] = ['find', 'ok', 'warn', 'bad', 'change']
const MAX_TURNS = 200
const ASKED = 1500

const zero = (): Counts => ({ read: 0, cmd: 0, edit: 0, agent: 0, web: 0, failed: 0 })
const withLast = (turns: Turn[], fn: (t: Turn) => Turn) => (turns.length ? [...turns.slice(0, -1), fn(turns[turns.length - 1]!)] : turns)

export function startTurn(turns: Turn[], prompt: string, at: number): Turn[] {
  const tag = prompt.match(/^\s*<([a-z][\w-]*)[^>]*>/)?.[1]
  const first =
    tag && tag !== 'pasted_content'
      ? `↳ ${tag.replace(/[-_]/g, ' ')}`
      : (prompt.replace(/<\/?pasted_content[^>]*>/g, '').split('\n').find(l => l.trim())?.trim() ?? '')
  const asked = tag && tag !== 'pasted_content' ? undefined : prompt.replace(/<\/?pasted_content[^>]*>/g, '').trim().slice(0, ASKED)
  return [...turns, { prompt: first, ...(asked && asked !== first ? { asked } : {}), at, counts: zero(), files: [], agents: [], commits: 0, findings: [], prs: tag && tag !== 'pasted_content' ? [] : prsIn(prompt, true), branches: [] }].slice(-MAX_TURNS)
}

export function recordTool(turns: Turn[], e: ToolEvent): Turn[] {
  return withLast(turns, t => {
    const counts = { ...t.counts }
    const kind = READ.includes(e.tool) ? 'read' : EDIT.includes(e.tool) ? 'edit' : AGENT.includes(e.tool) ? 'agent' : WEB.includes(e.tool) ? 'web' : e.tool === 'Bash' ? 'cmd' : null
    if (kind) counts[kind]++
    if (e.isError) counts.failed++
    const path = EDIT.includes(e.tool) ? String(e.input?.file_path ?? e.input?.notebook_path ?? '') : ''
    const command = e.tool === 'Bash' ? String(e.input?.command ?? '') : ''
    return {
      ...t,
      counts,
      files: path && !t.files.includes(path) ? [...t.files, path] : t.files,
      agents: AGENT.includes(e.tool) && e.input?.description ? [...t.agents, String(e.input.description)] : t.agents,
      commits: t.commits + (/\bgit\s+commit\b/.test(command) && !e.isError ? 1 : 0),
      tests: e.tests ?? t.tests,
      prs: union(t.prs ?? [], prsIn(`${command}\n${e.tool === 'Bash' ? (e.output ?? '') : ''}`, false)),
      branches: union(t.branches ?? [], pushedBranches(command)),
    }
  })
}

const LEFT_TO_DO = /^(still to do|to ?do|next( steps?)?|remaining|pending|not done( yet)?|left to do|follow.?ups?|open items|outstanding)\b/i
const ITEM = /^\s*(?:[-*•]|\d+[.)])\s+(.+)$/

function leftToDo(text: string): string[] {
  return splitSections(text)
    .filter(s => s.title && LEFT_TO_DO.test(plain(s.title)))
    .flatMap(s => s.parts.flatMap(p => ('text' in p ? p.text.split('\n') : [])))
    .flatMap(l => (l.match(ITEM)?.[1] ? [plain(l.match(ITEM)![1]!)] : []))
}

export function recordReply(turns: Turn[], text: string, at: number): Turn[] {
  return withLast(turns, t => {
    const findings = splitSections(text)
      .filter(s => s.title && FINDING_TONES.includes(s.tone))
      .map(s => ({ title: s.title!, tone: s.tone }))
    const asked = splitOptions(text)?.question || text.trim().split('\n').reverse().find(l => l.trim().endsWith('?'))?.trim()
    const todos = leftToDo(text)
    return { ...t, ms: at - t.at, findings, decision: asked || undefined, prs: union(t.prs ?? [], prsIn(text, true)), ...(todos.length ? { todos } : {}) }
  })
}

export function lead(turns: Turn[]): 'project' | 'arc' {
  return turns.some(t => t.counts.edit > 0 || t.commits > 0) ? 'project' : 'arc'
}
