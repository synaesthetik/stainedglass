import { expect, test } from 'claude-code/testing'
import { addAnchor, anchorFrom, anchorIndex, recall, search, turnsFromTranscript } from './anchors'
import type { Anchor } from './anchors'
import { recordReply, recordTool, startTurn } from './arc'

const T0 = Date.parse('2026-12-10T09:00:00Z')
const ctx = (n: number) => ({ session: 's1', branch: 'progress-inline', n })

const FOUND = `Fixed.

**Root cause**
The engine stores the row as \`stainedglass: **Progress** · …\`. The renderer looked the run up by its exact text, so it missed and drew the plain fallback.

**Still to do:**
- Re-capture docs/progress.svg`

const turnOf = (prompt: string, answer: string, edit = false) => {
  let t = startTurn([], prompt, T0)
  if (edit) t = recordTool(t, { tool: 'Edit', input: { file_path: '/r/hooks/register.tsx' } })
  return recordReply(t, answer, T0 + 60_000)[0]!
}

test('a turn with a finding becomes an anchor titled by it, with a gist of its body and a slug to say aloud', () => {
  const a = anchorFrom(turnOf('so no visualizations there?', FOUND, true), FOUND, ctx(12))!
  expect(a.id).toBe('a12')
  expect(a.title).toBe('Root cause')
  expect(a.slug).toBe('engine-stores-row-stainedglass')
  expect(a.gist).toContain('looked the run up by its exact text')
  expect(a.prompt).toBe('so no visualizations there?')
  expect(a.files).toEqual(['/r/hooks/register.tsx'])
  expect(a.todos).toEqual(['Re-capture docs/progress.svg'])
  expect(a.branch).toBe('progress-inline')
})

test('a decision asked is an anchor; small talk is not', () => {
  const asked = 'Two ways:\n\n1. Inline [recommended]\n2. Pane\n\nWhich one?'
  expect(anchorFrom(turnOf('progress?', asked), asked, ctx(1))?.title).toBe('Which one?')
  expect(anchorFrom(turnOf('thanks', 'You are welcome.'), 'You are welcome.', ctx(2))).toBeNull()
})

test('the record keeps one anchor per turn, newest last, capped', () => {
  const a = anchorFrom(turnOf('x', FOUND), FOUND, ctx(1))!
  let r: Anchor[] = []
  r = addAnchor(r, a)
  r = addAnchor(r, a)
  expect(r).toHaveLength(1)
  for (let i = 0; i < 400; i++) r = addAnchor(r, { ...a, id: `a${i + 2}`, at: a.at + i + 1 })
  expect(r.length).toBeLessThanOrEqual(300)
  expect(r.at(-1)!.id).toBe('a401')
})

test('search ranks anchors by the words they share with the query, across title, gist, prompt and files', () => {
  const r = [
    anchorFrom(turnOf('fix the gauge colour', '**Fixed**\nThe gauge was cyan when full.', true), '**Fixed**\nThe gauge was cyan when full.', ctx(1))!,
    anchorFrom(turnOf('so no visualizations there?', FOUND, true), FOUND, ctx(2))!,
  ]
  expect(search(r, 'why did progress draw plain text').map(a => a.id)).toEqual(['a2'])
  expect(search(r, 'cyan gauge').map(a => a.id)).toEqual(['a1'])
  expect(search(r, 'register.tsx').map(a => a.id).sort()).toEqual(['a1', 'a2'])
})

test('recall by id gives the full reply; by query a short list; with nothing the latest', () => {
  const r = [anchorFrom(turnOf('so no visualizations there?', FOUND, true), FOUND, ctx(7))!]
  expect(recall(r, { id: 'a7' })).toContain('The renderer looked the run up by its exact text')
  expect(recall(r, { id: 'a7' })).toContain('progress-inline')
  expect(recall(r, { query: 'exact text lookup' })).toMatch(/^a7 /m)
  expect(recall(r, {})).toMatch(/^a7 /m)
  expect(recall(r, { id: 'a99' })).toContain('No anchor a99')
})

test('the prompt index is short: the latest anchors, one line each, with how to fetch one', () => {
  const r = Array.from({ length: 40 }, (_, i) => ({ ...anchorFrom(turnOf('x', FOUND), FOUND, ctx(i + 1))!, at: T0 + i }))
  const text = anchorIndex(r)
  expect(text).toContain('recall')
  expect(text).toMatch(/^a40 /m)
  expect(text).not.toMatch(/^a1 /m)
  expect(text.split('\n').length).toBeLessThan(25)
  expect(anchorIndex([])).toBe('')
})

const line = (o: unknown) => JSON.stringify(o)
const JSONL = [
  line({ type: 'mode' }),
  line({ type: 'user', timestamp: '2026-12-09T10:00:00Z', gitBranch: 'main', message: { content: 'so no visualizations there?' } }),
  line({ type: 'assistant', timestamp: '2026-12-09T10:00:05Z', message: { content: [{ type: 'tool_use', name: 'Edit', input: { file_path: '/r/a.ts' } }] } }),
  line({ type: 'user', timestamp: '2026-12-09T10:00:06Z', message: { content: [{ type: 'tool_result', content: 'ok' }] } }),
  line({ type: 'assistant', timestamp: '2026-12-09T10:00:09Z', message: { content: [{ type: 'text', text: FOUND }] } }),
  line({ type: 'user', timestamp: '2026-12-09T10:01:00Z', isSidechain: true, message: { content: 'agent prompt' } }),
  line({ type: 'user', timestamp: '2026-12-09T10:02:00Z', isMeta: true, message: { content: 'meta' } }),
  'not json',
].join('\n')

test('a past transcript reads back as its turns: each prompt, its last reply, when, and the files it edited', () => {
  const turns = turnsFromTranscript(JSONL)
  expect(turns).toHaveLength(1)
  expect(turns[0]!.prompt).toBe('so no visualizations there?')
  expect(turns[0]!.answer).toBe(FOUND)
  expect(turns[0]!.branch).toBe('main')
  expect(turns[0]!.turn.files).toEqual(['/r/a.ts'])
})
