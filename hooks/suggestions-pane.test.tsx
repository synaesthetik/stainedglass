import { expect, test } from 'claude-code/testing'

const user = (text: string) => ({ role: 'user', text, toolUses: [] })
const said = (text: string) => ({ role: 'assistant', text, toolUses: [] })

const host = (on: any, taken: string[] = [], swap: (s: any, command: string) => void = () => {}) => {
  const s = { id: 's1', messages: [] as any[], opened: [] as any[], commands: [] as string[], copied: [] as string[], ran: [] as string[][], stored: [] as string[] }
  on('clock.now', () => ({ value: Date.parse('2026-12-31T12:41:00Z') }))
  on('tool.register', () => ({ value: {} }))
  on('command.register', (_: any, e: any) => {
    if (taken.includes(e.name)) throw new Error(`/${e.name} is taken`)
    s.commands.push(e.name)
    return { value: {} }
  })
  on('store.get', () => ({ value: undefined }))
  on('store.set', (_: any, e: any) => (s.stored.push(e.key), { value: undefined }))
  on('session.id', () => ({ value: s.id }))
  on('session.messages', (_: any, e: any) => ({ value: e?.last ? s.messages.slice(-e.last) : s.messages }))
  on('ui.open', (_: any, e: any) => (s.opened.push(e), { value: { isPlaced: true } }))
  on('ui.copy', (_: any, e: any) => (s.copied.push(e.text), { value: { isCopied: true } }))
  on('ui.toast', () => ({ value: undefined }))
  on('process.run', (_: any, e: any) => {
    s.ran.push(e.argv)
    return { value: { exitCode: 0, stdout: e.argv[1] === 'SHELL' ? '/bin/zsh\n' : '', stderr: '' } }
  })
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('turn.start', (_: any, e: any) => ({ turnId: e.turnId }))
  on('turn.complete', (_: any, e: any) => ({ text: e.answer }))
  on('command.run', (_: any, e: any) => (swap(s, e.command), {}))
  return s
}

const start = ($: any) => $.session.start({ cwd: '/r', surface: 'terminal', isInteractive: true })
const pane = ($: any, columns = 70) =>
  $.ui.mount({
    plugin: 'stainedglass',
    surface: 'terminal',
    component: 'Pane',
    requestId: 'cmd-suggestions',
    viewport: { columns: 160, rows: 40 },
    props: { title: 'Commands', isFocused: true, bodyColumns: columns, placement: 'dock', scroll: { offset: 0, bodyRows: 30 }, view: {} },
  } as never)
const drawn = async (ui: any) => (await ui.findAll({ type: 'Text' })).map((t: any) => t.text).join('\n')

async function turn($: any, s: any, prompt: string, ...replies: string[]) {
  s.messages.push(user(prompt), ...replies.map(said))
  await $.turn.start({ text: prompt, turnId: `u${s.messages.length}` })
  await $.turn.complete({ turnId: `u${s.messages.length}`, reason: 'answer', durationMs: 1, isAborted: false, answer: replies.at(-1) ?? '' })
}

test('/cmd-suggestions opens a focused pane that closes on Esc, with no model turn', async ($, on) => {
  const s = host(on)
  await start($)
  expect(s.commands).toContain('cmd-suggestions')
  await ($ as any).command.run({ command: 'cmd-suggestions', args: '' })
  expect(s.opened.map(o => [o.id, o.focus, o.closeOnEscape])).toEqual([['cmd-suggestions', true, true]])
})

test('when /cmd-suggestions is taken the command is /stainedglass-cmd-suggestions', async ($, on) => {
  const s = host(on, ['cmd-suggestions'])
  await start($)
  expect(s.commands).toContain('stainedglass-cmd-suggestions')
  await ($ as any).command.run({ command: 'stainedglass-cmd-suggestions', args: '' })
  expect(s.opened.map(o => o.id)).toEqual(['cmd-suggestions'])
})

test('the empty pane says so', async ($, on) => {
  host(on)
  await start($)
  const ui = await pane($)
  const text = await drawn(ui)
  expect(text).toContain('No commands yet.')
  expect(text).toContain('Commands Claude asks you to run will show up here, newest first.')
  await ui.unmount()
})

test('a reply\'s commands are listed newest first, text between tool calls included, a repeat counted', async ($, on) => {
  const s = host(on)
  await start($)
  await turn($, s, 'set up gizmo', 'Install it first:\n\n```bash\ngizmo install\n```', 'Then open the pane:\n\n`/widget-pane`')
  await turn($, s, 'again?', 'Install it again:\n\n```bash\ngizmo install\n```')
  const ui = await pane($)
  const text = await drawn(ui)
  expect(text).toContain('Commands · 2')
  expect(text.indexOf('Install it again')).toBeLessThan(text.indexOf('Then open the pane'))
  expect(text).toMatch(/\d\d:\d\d · x2/)
  expect(text).toContain('gizmo install')
  expect(text).toContain('/widget-pane')
  await ui.unmount()
})

test('each entry copies; a shell command also gets ▶, which types it into a terminal; a slash command does not', async ($, on) => {
  const s = host(on)
  await start($)
  await turn($, s, 'how?', 'Install it:\n\n```bash\ngizmo install\n```\n\nThen open the pane:\n\n`/widget-pane`')
  const ui = await pane($)
  const keys = (await ui.findAll({ type: 'Button' })).map((b: any) => b.key)
  expect(keys.filter((k: string) => k.startsWith('run:')).length).toBe(1)
  expect(keys.filter((k: string) => k.startsWith('copy:')).length).toBe(2)
  await ui.press({ key: keys.find((k: string) => k.startsWith('run:'))! })
  expect(s.ran.at(-1)!.join(' ')).toContain("print -z -- 'gizmo install'")
  await ui.press({ key: keys.filter((k: string) => k.startsWith('copy:'))[0]! })
  expect(s.copied).toEqual(['/widget-pane'])
  await ui.unmount()
})

test('a subagent\'s reply is not recorded', async ($, on) => {
  const s = host(on)
  await start($)
  s.messages.push(user('look into it'), said('Run this:\n\n```bash\ngizmo secret-agent\n```'))
  await ($ as any).turn.complete({ turnId: 'a1', agentId: 'agent-1', reason: 'answer', durationMs: 1, isAborted: false, answer: 'Run this:\n\n```bash\ngizmo secret-agent\n```' })
  const ui = await pane($)
  expect(await drawn(ui)).toContain('No commands yet.')
  await ui.unmount()
})

test('loaded partway through a session, the list fills once from the messages', async ($, on) => {
  const s = host(on)
  s.messages.push(user('earlier'), said('Install it:\n\n```bash\ngizmo install\n```'))
  await start($)
  await start($)
  const ui = await pane($)
  const text = await drawn(ui)
  expect(text).toContain('Commands · 1')
  expect(text).toContain('earlier')
  expect(text).not.toContain('x2')
  await ui.unmount()
})

test('/clear starts an empty list; /resume refills from the resumed messages', async ($, on) => {
  const s = host(on, [], (s, command) => {
    if (command === 'clear') ((s.id = 's2'), (s.messages = []))
    if (command === 'resume') ((s.id = 's3'), (s.messages = [user('old'), said('Deploy:\n\n```bash\nshipit push\n```')]))
  })
  await start($)
  await turn($, s, 'how?', 'Install it:\n\n```bash\ngizmo install\n```')
  await ($ as any).command.run({ command: 'clear', args: '' })
  let ui = await pane($)
  expect(await drawn(ui)).toContain('No commands yet.')
  await ui.unmount()
  await ($ as any).command.run({ command: 'resume', args: '' })
  ui = await pane($)
  const text = await drawn(ui)
  expect(text).toContain('shipit push')
  expect(text).not.toContain('gizmo install')
  await ui.unmount()
})

test('commands are never written to the store', async ($, on) => {
  const s = host(on)
  await start($)
  await turn($, s, 'how?', 'Install it:\n\n```bash\ngizmo install --token abc\n```')
  expect(s.stored.filter(k => /sugg|cmd/i.test(k))).toEqual([])
})

test('a long list scrolls inside the pane under a fixed header and footer', async ($, on) => {
  const s = host(on)
  await start($)
  for (let i = 0; i < 30; i++) await turn($, s, `step ${i}`, `Step ${i}:\n\n\`\`\`bash\ngizmo step ${i}\n\`\`\``)
  const ui = await pane($, 40)
  const scroller = (await ui.findAll({ type: 'Box' })).filter((b: any) => b.props.overflowY === 'scroll')
  expect(scroller.length).toBe(1)
  const text = await drawn(ui)
  expect(text).toContain('Commands · 30')
  expect(text).toContain('esc closes')
  await ui.unmount()
})
