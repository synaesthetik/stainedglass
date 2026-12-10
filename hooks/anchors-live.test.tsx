import { expect, test } from 'claude-code/testing'

const FOUND = `Fixed.

**Root cause**
The renderer looked the run up by its exact text, so it missed the prefixed row.`

const OLD = [
  { type: 'user', timestamp: '2026-12-09T10:00:00Z', gitBranch: 'main', message: { content: 'so no visualizations there?' } },
  { type: 'assistant', timestamp: '2026-12-09T10:00:09Z', message: { content: [{ type: 'text', text: FOUND }] } },
].map(l => JSON.stringify(l)).join('\n')

const host = (on: any, store = new Map<string, unknown>(), reads: string[] = []) => {
  let now = Date.parse('2026-12-10T12:00:00Z')
  on('clock.now', () => ({ value: (now += 61_000) }))
  on('tool.register', () => ({ value: {} }))
  on('command.register', () => ({ value: {} }))
  on('session.cwd', () => ({ value: '/r' }))
  on('session.id', () => ({ value: 's-now' }))
  on('session.info', () => ({ value: { transcriptPath: '/t/s-now.jsonl' } }))
  on('store.get', (_: any, e: any) => ({ value: store.get(e.key) }))
  on('store.set', (_: any, e: any) => (store.set(e.key, e.value), { value: undefined }))
  on('fs.list', (_: any, e: any) => ({ value: e.path === '/t' ? [{ name: 's-old.jsonl', kind: 'file' }, { name: 's-now.jsonl', kind: 'file' }] : [] }))
  on('fs.read', (_: any, e: any) => (reads.push(e.path), e.path === '/t/s-old.jsonl' ? { value: OLD } : { deny: 'ENOENT' }))
  on('process.run', (_: any, e: any) => {
    const cmd = e.argv.join(' ')
    if (cmd === 'git rev-parse --show-toplevel') return { value: { exitCode: 0, stdout: '/r\n', stderr: '' } }
    if (cmd.startsWith('git rev-parse --abbrev-ref')) return { value: { exitCode: 0, stdout: 'shading\n', stderr: '' } }
    return { value: { exitCode: 1, stdout: '', stderr: '' } }
  })
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('turn.start', (_: any, e: any) => ({ turnId: e.turnId }))
  on('turn.complete', (_: any, e: any) => ({ text: e.answer }))
  on('prompt.compose', () => ({ sections: [{ id: 'intro', text: 'You are Claude.', scope: 'shared' }] }))
  return { store, reads }
}

const start = ($: any) => $.session.start({ cwd: '/r', surface: 'terminal', isInteractive: true })
const recall = async ($: any, input: Record<string, unknown>) => ((await $.tool.call({ tool: 'mcp__stainedglass__recall', ...input } as never)) as any).result as string
const composed = async ($: any) => ((await $.prompt.compose({ model: 'm', promptModel: 'm', surfaces: ['terminal'], tools: [], outputStyle: null, traits: [] })) as any).sections

test('the first session in a repo backfills anchors from its earlier transcripts, not its own, and lists them in the system prompt', async ($, on) => {
  const { store, reads } = host(on)
  await start($)
  expect(reads).toEqual(['/t/s-old.jsonl'])
  expect((store.get('anchors:/r') as any[]).map(a => [a.id, a.title, a.session])).toEqual([['a1', 'Root cause', 's-old']])
  const anchors = (await composed($)).find((s: any) => s.id === 'stainedglass:anchors')
  expect(anchors.scope).toBe('session')
  expect(anchors.text).toMatch(/^a1 2026-12-09 /m)
  expect(await recall($, { id: 'a1' })).toContain('looked the run up by its exact text')
  expect(await recall($, { query: 'renderer prefixed row' })).toMatch(/^a1 /)
})

test('a later session reads the kept record and does not re-read transcripts', async ($, on) => {
  const store = new Map<string, unknown>([['anchors:/r', []]])
  const { reads } = host(on, store)
  await start($)
  expect(reads).toEqual([])
  expect((await composed($)).some((s: any) => s.id === 'stainedglass:anchors')).toBe(false)
})

test('a turn that finds something becomes the next anchor and its reply carries the chip; the prompt index stays as it was', async ($, on) => {
  host(on)
  await start($)
  const before = (await composed($)).find((s: any) => s.id === 'stainedglass:anchors').text
  const answer = '**Found**\nThe gauge turned cyan because max was zero.'
  await ($ as any).turn.start({ text: 'why is the gauge cyan?', turnId: 'u1' })
  await ($ as any).turn.complete({ turnId: 'u1', reason: 'answer', durationMs: 1, isAborted: false, answer })
  expect(await recall($, { id: 'a2' })).toContain('max was zero')
  expect(await recall($, { id: 'a2' })).toContain('shading')
  expect((await composed($)).find((s: any) => s.id === 'stainedglass:anchors').text).toBe(before)
  const ui = await $.ui.mount({ plugin: 'stainedglass', surface: 'terminal', component: 'AssistantMessage', requestId: 'r1', viewport: { columns: 100, rows: 40 }, props: { text: answer, isFirstOfReply: true } } as never)
  const texts = (await ui.findAll({ type: 'Text' })).map((t: any) => t.text).join('\n')
  expect(texts).toMatch(/◆ a2 · gauge-turned-cyan-because/)
  await ui.unmount()
})
