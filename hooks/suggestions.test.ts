import { expect, test } from 'claude-code/testing'
import { CAP, fromMessages, merge, suggestionsIn, thisTurn } from './suggestions'

const T0 = Date.parse('2026-12-31T12:41:00Z')

test('a shell block is one suggestion, its intent the sentence leading into it', () => {
  const reply = 'The cache is stale. Clear it and rebuild:\n\n```bash\nwidgetctl cache clear --all\n```'
  expect(suggestionsIn(reply, 'why is the build slow?')).toEqual([{ command: 'widgetctl cache clear --all', kind: 'shell', intent: 'Clear it and rebuild' }])
})

test('a multi-line command stays together as one entry', () => {
  const reply = 'Run both from the repo root:\n\n```sh\ncd ~/src/gizmo\nmake fixtures \\\n  --seed 42\n```'
  const [found] = suggestionsIn(reply, 'x')
  expect(found!.command).toBe('cd ~/src/gizmo\nmake fixtures \\\n  --seed 42')
})

test('several blocks in one reply are each found, in the order written', () => {
  const reply = 'First stop the worker:\n\n```bash\ngizmo worker stop\n```\n\nThen start it again with more memory:\n\n```zsh\ngizmo worker start --mem 2g\n```'
  expect(suggestionsIn(reply, 'x').map(f => [f.command, f.intent])).toEqual([
    ['gizmo worker stop', 'First stop the worker'],
    ['gizmo worker start --mem 2g', 'Then start it again with more memory'],
  ])
})

test('the intent falls back to the section title, then to the first line of the prompt', () => {
  const titled = '**Restart the queue**\n\n```bash\nqueuectl restart\n```'
  expect(suggestionsIn(titled, 'x')[0]!.intent).toBe('Restart the queue')
  const bare = '```shell\nqueuectl drain\n```'
  expect(suggestionsIn(bare, 'how do I drain the queue?\nit is stuck')[0]!.intent).toBe('how do I drain the queue?')
  const afterCode = '## Deploy\n\n```bash\nshipit build\n```\n```bash\nshipit push\n```'
  expect(suggestionsIn(afterCode, 'x')[1]!.intent).toBe('Deploy')
})

test('the intent is plain text, its markdown stripped and its length cut', () => {
  const reply = 'Then **re-run** the `gizmo` [sync](https://example.com/sync) job:\n\n```bash\ngizmo sync\n```'
  expect(suggestionsIn(reply, 'x')[0]!.intent).toBe('Then re-run the gizmo sync job')
  const long = `${'word '.repeat(40)}end:\n\n\`\`\`bash\ngizmo sync\n\`\`\``
  const intent = suggestionsIn(long, 'x')[0]!.intent
  expect(intent.length).toBeLessThanOrEqual(100)
  expect(intent.endsWith('…')).toBe(true)
})

test('the lead-in is the last sentence before the block, its list marker dropped', () => {
  const reply = 'The port is taken. Free it first:\n\n```bash\nportctl free 8080\n```'
  expect(suggestionsIn(reply, 'x')[0]!.intent).toBe('Free it first')
  const listed = '1. Log in to the registry:\n   ```bash\n   regctl login\n   ```'
  expect(suggestionsIn(listed, 'x')[0]!.intent).toBe('Log in to the registry')
})

test('slash commands and ! lines alone in a text or untagged fence, or as a lone inline-code line, count', () => {
  const reply = [
    'Open the pane:',
    '',
    '`/widget-pane`',
    '',
    'Then sign in from the prompt:',
    '',
    '```',
    '! widgetctl login',
    '```',
    '',
    'Or reset it:',
    '',
    '```text',
    '/widget-reset --hard',
    '```',
  ].join('\n')
  expect(suggestionsIn(reply, 'x')).toEqual([
    { command: '/widget-pane', kind: 'slash', intent: 'Open the pane' },
    { command: '! widgetctl login', kind: 'bang', intent: 'Then sign in from the prompt' },
    { command: '/widget-reset --hard', kind: 'slash', intent: 'Or reset it' },
  ])
})

test('code in other languages, paths, and inline code inside a sentence are not suggestions', () => {
  const reply = [
    'The handler:',
    '',
    '```ts',
    'export const run = () => gizmo()',
    '```',
    '',
    '```json',
    '{ "a": 1 }',
    '```',
    '',
    '`/usr/local/bin/gizmo`',
    '',
    'You could run `gizmo sync` later.',
    '',
    '```',
    'gizmo sync',
    'gizmo push',
    '```',
  ].join('\n')
  expect(suggestionsIn(reply, 'x')).toEqual([])
})

test('examples and file excerpts are left out by the lead-in rule; a block with no lead-in is kept', () => {
  const leftOut = [
    'Here is what the hook in deploy.sh:\n\n```bash\nset -e\n```',
    'Add this to ~/.zshrc:\n\n```zsh\nexport GIZMO_HOME=~/gizmo\n```',
    'For example, a run might look like:\n\n```bash\ngizmo run --dry\n```',
    'The output looks like this:\n\n```bash\ngizmo status\n```',
    'An excerpt of the script:\n\n```bash\nfor f in *; do echo $f; done\n```',
    'Something like, e.g.:\n\n```bash\ngizmo lint\n```',
    'The file contains:\n\n```bash\ngizmo boot\n```',
    'Save it as a script:\n\n```bash\n#!/bin/bash\ngizmo boot\n```',
  ]
  for (const reply of leftOut) expect(suggestionsIn(reply, 'x')).toEqual([])
  expect(suggestionsIn('```bash\ngizmo boot\n```', 'boot it').map(f => f.command)).toEqual(['gizmo boot'])
  expect(suggestionsIn('Run the build script:\n\n```bash\n./scripts/build.sh --fast\n```', 'x').map(f => f.command)).toEqual(['./scripts/build.sh --fast'])
})

test('merging puts the newest first and a repeat becomes one entry, moved to the top with the latest intent and a count', () => {
  let list = merge([], [{ command: 'gizmo a', kind: 'shell', intent: 'first' }], T0)
  list = merge(list, [{ command: 'gizmo b', kind: 'shell', intent: 'second' }, { command: '/widget-pane', kind: 'slash', intent: 'third' }], T0 + 60_000)
  expect(list.map(s => s.command)).toEqual(['/widget-pane', 'gizmo b', 'gizmo a'])
  list = merge(list, [{ command: 'gizmo a  \n', kind: 'shell', intent: 'again' }], T0 + 120_000)
  expect(list.map(s => s.command)).toEqual(['gizmo a', '/widget-pane', 'gizmo b'])
  expect(list[0]).toEqual({ command: 'gizmo a', kind: 'shell', intent: 'again', at: T0 + 120_000, count: 2 })
  list = merge(list, [{ command: 'gizmo a', kind: 'shell', intent: 'third time' }], T0 + 180_000)
  expect(list[0]!.count).toBe(3)
  expect(list.length).toBe(3)
})

test('the list is capped, dropping the oldest', () => {
  const found = Array.from({ length: CAP + 5 }, (_, i) => ({ command: `gizmo ${i}`, kind: 'shell' as const, intent: 'x' }))
  const list = merge([], found, T0)
  expect(list.length).toBe(CAP)
  expect(list[0]!.command).toBe(`gizmo ${CAP + 4}`)
  expect(list.at(-1)!.command).toBe('gizmo 5')
})

test('an empty reply or prompt leaves an empty list empty', () => {
  expect(suggestionsIn('', '')).toEqual([])
  expect(merge([], [], T0)).toEqual([])
  expect(fromMessages([])).toEqual([])
})

const user = (text: string) => ({ role: 'user' as const, text, toolUses: [] })
const said = (text: string) => ({ role: 'assistant' as const, text, toolUses: [] })
const ran = (command: string) => ({ role: 'assistant' as const, text: '', toolUses: [{ name: 'Bash', input: { command } }] })
const result = () => ({ role: 'user' as const, text: '', toolUses: [], toolResults: [{ tool_use_id: 't', text: '```bash\ngizmo leaked\n```', isError: false }] })

test('this turn is the assistant text since the last prompt, text between tool calls included, and its prompt', () => {
  const messages = [
    user('older question'),
    said('Old:\n\n```bash\ngizmo old\n```'),
    user('<system-reminder>\nnoise\n</system-reminder>\nwhy does the sync hang?\nmore'),
    said('Checking first. Try this meanwhile:\n\n```bash\ngizmo sync --verbose\n```'),
    ran('gizmo internal-check'),
    result(),
    said('Done. Then retry:\n\n```bash\ngizmo sync --retry\n```'),
  ]
  const turn = thisTurn(messages as never)
  expect(turn.prompt).toBe('why does the sync hang?')
  expect(turn.replies.length).toBe(2)
})

test('filling from the messages walks every turn, oldest first, leaving out what Claude ran and tool output', () => {
  const messages = [
    user('set it up'),
    said('Install it:\n\n```bash\ngizmo install\n```'),
    ran('gizmo self-run'),
    result(),
    user('<task-notification>\n<task-id>b1</task-id>\n</task-notification>'),
    said('```bash\ngizmo install\n```'),
    user('and then?'),
    said('Open it with\n\n`/widget-pane`'),
  ]
  const list = fromMessages(messages as never)
  expect(list.map(s => [s.command, s.count, s.at])).toEqual([
    ['/widget-pane', 1, undefined],
    ['gizmo install', 2, undefined],
  ])
  expect(list[1]!.intent).toBe('Install it')
})
