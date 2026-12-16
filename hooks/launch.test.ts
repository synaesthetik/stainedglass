import { expect, test } from 'claude-code/testing'
import { launchArgv, terminalOf } from './launch'

test('the terminal is cmux inside cmux, iTerm2 inside iTerm2, and Terminal otherwise', () => {
  expect(terminalOf({ cmux: '/A/cmux', termProgram: 'iTerm.app' })).toEqual({ name: 'cmux', bin: '/A/cmux' })
  expect(terminalOf({ termProgram: 'iTerm.app' })).toEqual({ name: 'iTerm2', bin: 'osascript' })
  expect(terminalOf({ termProgram: 'Apple_Terminal' })).toEqual({ name: 'Terminal', bin: 'osascript' })
  expect(terminalOf({})).toEqual({ name: 'Terminal', bin: 'osascript' })
})

const PRELOAD = ` print -z -- 'echo '\\''hi'\\'' "x"'; clear`

const ARGV: [string, ReturnType<typeof terminalOf>, string[]][] = [
  ['cmux opens a split whose shell loads the command onto its prompt', { name: 'cmux', bin: '/A/cmux' }, ['/A/cmux', 'new-split', 'down', '--focus', 'true', '--command', PRELOAD]],
  [
    'iTerm2 opens a window and types the loading line into it',
    { name: 'iTerm2', bin: 'osascript' },
    ['osascript', '-e', 'tell application "iTerm2"', '-e', 'activate', '-e', 'create window with default profile', '-e', `tell current session of current window to write text " print -z -- 'echo '\\\\''hi'\\\\'' \\"x\\"'; clear"`, '-e', 'end tell'],
  ],
  [
    'Terminal runs the loading line in a new window',
    { name: 'Terminal', bin: 'osascript' },
    ['osascript', '-e', 'tell application "Terminal"', '-e', 'activate', '-e', `do script " print -z -- 'echo '\\\\''hi'\\\\'' \\"x\\"'; clear"`, '-e', 'end tell'],
  ],
]
for (const [name, terminal, argv] of ARGV)
  test(name, () => {
    expect(launchArgv(terminal, `echo 'hi' "x"\n`)).toEqual(argv)
  })
