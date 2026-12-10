import { expect, test } from 'claude-code/testing'

const FOUND = `Fixed.

**Root cause**
The renderer looked the run up by its exact text, so it missed the prefixed row.`

const OLD = [
  { type: 'user', timestamp: '2026-12-09T10:00:00Z', gitBranch: 'main', message: { content: 'so no visualizations there?' } },
  { type: 'assistant', timestamp: '2026-12-09T10:00:09Z', message: { content: [{ type: 'text', text: FOUND }] } },
].map(l => JSON.stringify(l)).join('\n')

const host = (on: any, store = new Map<string, unknown>(), reads: string[] = [], fs: { list?: any; read?: any } = {}, tools: Record<string, string> = {}) => {
  let now = Date.parse('2026-12-10T12:00:00Z')
  on('clock.now', () => ({ value: (now += 61_000) }))
  on('tool.register', (_: any, e: any) => ((tools[e.name] = e.description), { value: {} }))
  on('command.register', () => ({ value: {} }))
  on('session.cwd', () => ({ value: '/r' }))
  on('session.id', () => ({ value: 's-now' }))
  on('session.info', () => ({ value: { transcriptPath: '/t/s-now.jsonl' } }))
  on('store.get', (_: any, e: any) => ({ value: store.get(e.key) }))
  on('store.set', (_: any, e: any) => (store.set(e.key, e.value), { value: undefined }))
  on('fs.list', fs.list ?? ((_: any, e: any) => ({ value: e.path === '/t' ? [{ name: 's-old.jsonl', kind: 'file' }, { name: 's-now.jsonl', kind: 'file' }] : [] })))
  on('fs.read', fs.read ?? ((_: any, e: any) => (reads.push(e.path), e.path === '/t/s-old.jsonl' ? { value: OLD } : { deny: 'ENOENT' })))
  on('process.run', (_: any, e: any) => {
    const cmd = e.argv.join(' ')
    if (cmd === 'git rev-parse --show-toplevel') return { value: { exitCode: 0, stdout: '/r\n', stderr: '' } }
    if (cmd.startsWith('git rev-parse --abbrev-ref')) return { value: { exitCode: 0, stdout: 'shading\n', stderr: '' } }
    return { value: { exitCode: 1, stdout: '', stderr: '' } }
  })
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('turn.start', (_: any, e: any) => ({ turnId: e.turnId }))
  on('turn.complete', (_: any, e: any) => ({ text: e.answer }))
  on('store.delete', (_: any, e: any) => (store.delete(e.key), { value: { isDeleted: true, version: 0 } }))
  return { store, reads }
}

const start = ($: any) => $.session.start({ cwd: '/r', surface: 'terminal', isInteractive: true })
const recall = async ($: any, input: Record<string, unknown>) => ((await $.tool.call({ tool: 'mcp__stainedglass__recall', ...input } as never)) as any).result as string

test('the first session in a repo backfills anchors from its earlier transcripts, not its own, and lists the latest in the recall tool', async ($, on) => {
  const tools: Record<string, string> = {}
  const { store, reads } = host(on, new Map([['anchors:/r', [{ id: 'a1' }]]]), [], {}, tools)
  await start($)
  expect(reads).toEqual(['/t/s-old.jsonl'])
  expect((store.get('anchors-3:/r') as any[]).map(a => [a.id, a.title, a.session])).toEqual([['a1', 'Root cause', 's-old']])
  expect(store.has('anchors:/r')).toBe(false)
  expect(tools.recall).toMatch(/^a1 2026-12-09 /m)
  expect(await recall($, { id: 'a1' })).toContain('looked the run up by its exact text')
  expect(await recall($, { query: 'renderer prefixed row' })).toMatch(/^a1 /)
})

test('a later session reads the kept record and does not re-read transcripts', async ($, on) => {
  const store = new Map<string, unknown>([['anchors-3:/r', []]])
  const tools: Record<string, string> = {}
  const { reads } = host(on, store, [], {}, tools)
  await start($)
  expect(reads).toEqual([])
  expect(tools.recall).not.toMatch(/^a\d+ /m)
})

test('a turn that finds something becomes the next anchor and its reply carries the chip', async ($, on) => {
  host(on)
  await start($)
  const answer = '**Found**\nThe gauge turned cyan because max was zero.'
  await ($ as any).turn.start({ text: 'why is the gauge cyan?', turnId: 'u1' })
  await ($ as any).turn.complete({ turnId: 'u1', reason: 'answer', durationMs: 1, isAborted: false, answer })
  expect(await recall($, { id: 'a2' })).toContain('max was zero')
  expect(await recall($, { id: 'a2' })).toContain('shading')
  const ui = await $.ui.mount({ plugin: 'stainedglass', surface: 'terminal', component: 'AssistantMessage', requestId: 'r1', viewport: { columns: 100, rows: 40 }, props: { text: answer, isFirstOfReply: true } } as never)
  const texts = (await ui.findAll({ type: 'Text' })).map((t: any) => t.text).join('\n')
  expect(texts).toMatch(/◆ a2 · gauge-turned-cyan-because/)
  await ui.unmount()
})

test('a transcript over the 4 MiB read limit, counted with its escapes, is read in line-aligned ranges, so its turns are not lost', async ($, on) => {
  const store = new Map<string, unknown>()
  const filler = JSON.stringify({ type: 'mode', pad: 'é'.repeat(50), quoted: '"x"'.repeat(20) })
  const big = [...Array.from({ length: 30_000 }, () => filler), OLD, ...Array.from({ length: 30_000 }, () => filler)].join('\n')
  const bytes = new TextEncoder().encode(big)
  const LIMIT = 4 * 1024 * 1024
  host(on, store, [], {
    list: (_: any, e: any) => ({ value: e.path === '/t' ? [{ name: 's-big.jsonl', kind: 'file', size: bytes.length }] : [] }),
    read: (_: any, e: any) => {
    if (e.path !== '/t/s-big.jsonl') return { deny: 'ENOENT' }
    const offset = e.offset ?? 0
    const length = e.length ?? bytes.length - offset
    const text = new TextDecoder().decode(bytes.slice(offset, offset + length))
    // The cap is on the answer as it crosses into the plugin, escapes and all, not on the file's bytes.
    if (JSON.stringify(text).length > LIMIT) return { deny: 'over the limit' }
    return { value: text }
    },
  })
  await start($)
  expect((store.get('anchors-3:/r') as any[]).map(a => a.title)).toEqual(['Root cause'])
})
